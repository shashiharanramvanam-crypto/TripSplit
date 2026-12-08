import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../lib/auth/AuthContext';
import {
  ApiError,
  claimGuestMemberProfile,
  getTripOrPreviewByJoinCode,
  joinTripAsMember,
  launchOrResetDemoTrip,
  setTripStatus,
  subscribeToTripChanges,
  type SyncStatus,
} from '../lib/api/tripService';
import type { TripBundle, TripInvitePreview } from '../types/trip';

export type WorkspaceTabKey = 'route' | 'expenses' | 'balances' | 'members' | 'settlement';

export function useTripWorkspace(joinCode: string, inviteToken?: string | null) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [invitePreview, setInvitePreview] = useState<TripInvitePreview | null>(null);
  const [accessDenied, setAccessDenied] = useState<{ code: string; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTabKey>('route');
  const [currentMemberId, setCurrentMemberId] = useState<string | null>(null);
  const [joinGateOpen, setJoinGateOpen] = useState(false);

  const [joiningInvite, setJoiningInvite] = useState(false);
  const [joinInviteError, setJoinInviteError] = useState<string | null>(null);
  const [claimingGuest, setClaimingGuest] = useState(false);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [activeConnections, setActiveConnections] = useState(1);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const skipNextAutoReloadRef = useRef(false);

  const stripInviteQueryParam = useCallback((code: string) => {
    if (typeof window !== 'undefined' && window.location.search.includes('invite=')) {
      window.history.replaceState({}, '', `/trip/${encodeURIComponent(code)}`);
    }
  }, []);

  const loadBundle = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
        setAccessDenied(null);
      }
      try {
        const result = await getTripOrPreviewByJoinCode(joinCode, inviteToken);
        if (result.kind === 'preview') {
          setBundle(null);
          setInvitePreview(result.preview);
          setAccessDenied(null);
          setCurrentMemberId(null);
          setJoinGateOpen(false);
          return;
        }

        const fetched = result.bundle;
        setBundle(fetched);
        setInvitePreview(null);
        setAccessDenied(null);

        const key = `tripsplit_member_${fetched.trip.id}`;

        if (fetched.trip.visibility === 'private') {
          const accountMember = user
            ? fetched.members.find((m) => m.userId === user.id)
            : undefined;
          if (accountMember) {
            setCurrentMemberId(accountMember.id);
            localStorage.setItem(key, accountMember.id);
          } else {
            const savedId = localStorage.getItem(key);
            const validSaved = fetched.members.find((m) => m.id === savedId);
            setCurrentMemberId(validSaved ? validSaved.id : null);
          }
          setJoinGateOpen(false);
          stripInviteQueryParam(fetched.trip.joinCode);
          return;
        }

        const savedId = localStorage.getItem(key);
        const validSaved = fetched.members.find((m) => m.id === savedId);
        if (validSaved) {
          setCurrentMemberId(validSaved.id);
          setJoinGateOpen(false);
        } else if (user) {
          const accountMember = fetched.members.find((m) => m.userId === user.id);
          if (accountMember) {
            localStorage.setItem(key, accountMember.id);
            setCurrentMemberId(accountMember.id);
            setJoinGateOpen(false);
          } else if (fetched.trip.isDemo && fetched.members[0]) {
            const admin = fetched.members.find((m) => m.role === 'admin') ?? fetched.members[0];
            localStorage.setItem(key, admin.id);
            setCurrentMemberId(admin.id);
            setJoinGateOpen(false);
          } else {
            setCurrentMemberId(null);
            setJoinGateOpen(true);
          }
        } else if (fetched.trip.isDemo && fetched.members[0]) {
          const admin = fetched.members.find((m) => m.role === 'admin') ?? fetched.members[0];
          localStorage.setItem(key, admin.id);
          setCurrentMemberId(admin.id);
          setJoinGateOpen(false);
        } else {
          setCurrentMemberId(null);
          setJoinGateOpen(true);
        }
      } catch (err) {
        if (
          err instanceof ApiError &&
          (err.status === 403 || err.code === 'PRIVATE_TRIP' || err.code === 'INVITE_REVOKED')
        ) {
          setBundle(null);
          setInvitePreview(null);
          setAccessDenied({
            code: err.code || 'PRIVATE_TRIP',
            message: err.message,
          });
        } else if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load trip.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [joinCode, inviteToken, user, stripInviteQueryParam]
  );

  useEffect(() => {
    if (skipNextAutoReloadRef.current) {
      skipNextAutoReloadRef.current = false;
      return;
    }
    loadBundle(false);
  }, [loadBundle]);

  const loadedJoinCode = bundle?.trip.joinCode ?? null;
  const loadedTripId = bundle?.trip.id;
  useEffect(() => {
    if (!loadedJoinCode) return;
    const unsubscribe = subscribeToTripChanges(
      loadedJoinCode,
      () => {
        loadBundle(true);
      },
      (status, connections) => {
        setSyncStatus(status);
        if (typeof connections === 'number') {
          setActiveConnections(connections);
        }
      },
      loadedTripId
    );
    return unsubscribe;
  }, [loadedJoinCode, loadedTripId, loadBundle]);

  const currentMember = bundle?.members.find((m) => m.id === currentMemberId) ?? null;

  const handleSelectMember = (memberId: string) => {
    if (!bundle || bundle.trip.visibility === 'private') return;
    localStorage.setItem(`tripsplit_member_${bundle.trip.id}`, memberId);
    setCurrentMemberId(memberId);
    setJoinGateOpen(false);
  };

  const handleJoinAsNew = async (name: string) => {
    if (!bundle) return;
    const { bundle: updated, member } = await joinTripAsMember(
      bundle.trip.id,
      name,
      undefined,
      inviteToken
    );
    localStorage.setItem(`tripsplit_member_${updated.trip.id}`, member.id);
    setBundle(updated);
    setCurrentMemberId(member.id);
    setJoinGateOpen(false);
    showToast(`Welcome, ${member.name}! Your join timestamp has been recorded.`, 'success');
  };

  const handleCompleteInviteJoin = async (displayName: string, preview: TripInvitePreview) => {
    setJoinInviteError(null);
    const trimmed = displayName.trim();
    if (!trimmed) {
      setJoinInviteError('Please enter your display name to join this trip.');
      return;
    }
    setJoiningInvite(true);
    try {
      const { bundle: updated, member } = await joinTripAsMember(
        preview.trip.id,
        trimmed,
        undefined,
        preview.inviteToken
      );
      localStorage.setItem(`tripsplit_member_${updated.trip.id}`, member.id);
      setBundle(updated);
      setInvitePreview(null);
      setCurrentMemberId(member.id);
      stripInviteQueryParam(updated.trip.joinCode);
      showToast(`Joined ${updated.trip.name} as ${member.name}.`, 'success');
    } catch (err) {
      setJoinInviteError(err instanceof Error ? err.message : 'Unable to join this trip.');
    } finally {
      setJoiningInvite(false);
    }
  };

  const handleClaimGuestProfile = async (tripId: string, memberId: string) => {
    setClaimingGuest(true);
    try {
      const updated = await claimGuestMemberProfile(tripId, memberId);
      setBundle(updated);
      showToast('Trip saved to your account! You can now open it anytime from My Trips.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to link guest profile.', 'error');
    } finally {
      setClaimingGuest(false);
    }
  };

  const handleToggleTripStatus = async () => {
    if (!bundle) return;
    const nextStatus = bundle.trip.status === 'closed' ? 'active' : 'closed';
    setTogglingStatus(true);
    try {
      const updated = await setTripStatus(bundle.trip.id, nextStatus);
      setBundle(updated);
      if (nextStatus === 'closed') {
        setActiveTab('settlement');
        showToast('Trip closed. Final settlement dashboard generated.', 'success');
      } else {
        showToast('Trip reopened for editing.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update trip status.', 'error');
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleResetDemo = async () => {
    setResettingDemo(true);
    try {
      const { bundle: fresh } = await launchOrResetDemoTrip(true);
      setBundle(fresh);
      const admin = fresh.members.find((m) => m.role === 'admin') ?? fresh.members[0];
      if (admin) {
        localStorage.setItem(`tripsplit_member_${fresh.trip.id}`, admin.id);
        setCurrentMemberId(admin.id);
      }
      setActiveTab('route');
      showToast('Demo trip reset to initial Rajasthan Trip scenario.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reset demo.', 'error');
    } finally {
      setResettingDemo(false);
    }
  };

  const markSkipNextAutoReload = useCallback(() => {
    skipNextAutoReloadRef.current = true;
  }, []);

  return {
    bundle,
    setBundle,
    invitePreview,
    accessDenied,
    loading,
    error,
    activeTab,
    setActiveTab,
    currentMemberId,
    currentMember,
    joinGateOpen,
    joiningInvite,
    joinInviteError,
    claimingGuest,
    syncStatus,
    activeConnections,
    togglingStatus,
    resettingDemo,
    loadBundle,
    handleSelectMember,
    handleJoinAsNew,
    handleCompleteInviteJoin,
    handleClaimGuestProfile,
    handleToggleTripStatus,
    handleResetDemo,
    markSkipNextAutoReload,
  };
}
