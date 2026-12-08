import React, { useState } from 'react';
import { Copy, Check, Lock, PauseCircle, PlayCircle, RefreshCw } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';
import { rotateTripInviteLink, setTripInviteEnabled } from '../../lib/api/tripService';
import type { Member, Trip, TripBundle } from '../../types/trip';

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
  trip: Trip;
  currentMember: Member | null;
  onTripUpdated?: (bundle: TripBundle) => void;
}

export function InviteModal({
  open,
  onClose,
  trip,
  currentMember,
  onTripUpdated,
}: InviteModalProps) {
  const { showToast } = useToast();
  const [copiedField, setCopiedField] = useState<'url' | 'code' | null>(null);
  const [togglingInvite, setTogglingInvite] = useState(false);
  const [rotatingInvite, setRotatingInvite] = useState(false);

  const isPrivate = trip.visibility === 'private';
  const isAdmin = currentMember?.role === 'admin';
  const inviteEnabled = trip.inviteEnabled !== false;

  const basePath =
    typeof window !== 'undefined'
      ? `${window.location.origin}/trip/${trip.joinCode}`
      : `/trip/${trip.joinCode}`;

  const shareUrl =
    isPrivate && trip.inviteToken
      ? `${basePath}?invite=${encodeURIComponent(trip.inviteToken)}`
      : basePath;

  const copyText = async (text: string, field: 'url' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // fallback ignored
    }
  };

  const handleToggleInvite = async () => {
    setTogglingInvite(true);
    try {
      const updated = await setTripInviteEnabled(trip.id, !inviteEnabled);
      onTripUpdated?.(updated);
      showToast(
        !inviteEnabled
          ? 'Invite link resumed. Friends can join again.'
          : 'Invite link paused. Existing members keep full access.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update invite status.', 'error');
    } finally {
      setTogglingInvite(false);
    }
  };

  const handleRotateInvite = async () => {
    setRotatingInvite(true);
    try {
      const updated = await rotateTripInviteLink(trip.id);
      onTripUpdated?.(updated);
      showToast('New invite link generated. Previous invite links are now invalid.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to regenerate invite link.', 'error');
    } finally {
      setRotatingInvite(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isPrivate ? 'Private trip invite link' : 'Invite friends to this trip'}
      subtitle={
        isPrivate
          ? 'Only people with this active invite link can join. Existing members keep access even if you pause or rotate the link.'
          : 'Anyone with the link or code can join anytime. Their join timestamp is recorded automatically.'
      }
    >
      <div className="space-y-5">
        {isPrivate && (
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 dark:bg-neutral-900/70 border border-slate-200 dark:border-neutral-800 rounded-xl text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-neutral-200">
              <Lock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Private member-only trip
            </span>
            <span
              className={
                inviteEnabled
                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                  : 'text-amber-700 dark:text-amber-400 font-medium'
              }
            >
              {inviteEnabled ? 'Invite link active' : 'Invites paused'}
            </span>
          </div>
        )}

        <div>
          <p className="text-xs font-medium text-slate-600 dark:text-neutral-400 mb-1.5">
            {isPrivate ? 'Revocable invite link' : 'Shareable invite link'}
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Shareable invite link"
              className={`flex-1 min-w-0 px-3 py-2.5 text-xs font-mono-num bg-slate-50 dark:bg-black border border-slate-200 dark:border-neutral-700 rounded-lg ${
                isPrivate && !inviteEnabled
                  ? 'text-slate-400 dark:text-neutral-600 line-through'
                  : 'text-slate-700 dark:text-neutral-200'
              }`}
            />
            <button
              type="button"
              onClick={() => copyText(shareUrl, 'url')}
              disabled={isPrivate && !inviteEnabled}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedField === 'url' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied link
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy link
                </>
              )}
            </button>
          </div>
          {isPrivate && !inviteEnabled && (
            <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">
              New joins are currently paused. Resume invites to share this link again.
            </p>
          )}
        </div>

        {!isPrivate && (
          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-neutral-400 mb-1.5">Trip join code</p>
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 dark:bg-neutral-900/70 border border-slate-200 dark:border-neutral-700 rounded-xl">
              <span className="text-xl font-bold font-mono-num tracking-wider text-slate-900 dark:text-neutral-100">
                {trip.joinCode}
              </span>
              <button
                type="button"
                onClick={() => copyText(trip.joinCode, 'code')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-600 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap"
              >
                {copiedField === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy code
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {isPrivate && isAdmin && (
          <div className="pt-3 border-t border-slate-200 dark:border-neutral-800 space-y-2.5">
            <p className="text-xs font-medium text-slate-700 dark:text-neutral-300">
              Trip Admin link controls
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleToggleInvite}
                disabled={togglingInvite || rotatingInvite}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                {inviteEnabled ? (
                  <>
                    <PauseCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    {togglingInvite ? 'Pausing...' : 'Pause invites'}
                  </>
                ) : (
                  <>
                    <PlayCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    {togglingInvite ? 'Resuming...' : 'Resume invites'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleRotateInvite}
                disabled={rotatingInvite || togglingInvite}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${rotatingInvite ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {rotatingInvite ? 'Regenerating...' : 'Regenerate link'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-relaxed">
              Regenerating immediately invalidates previously shared invite URLs while keeping current group members connected.
            </p>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 dark:border-neutral-800 text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
          Late-joiner protection: friends who join mid-trip (with an account or as a guest) are not charged for expenses dated prior to their join time unless a Trip Admin enables an override.
        </div>
      </div>
    </Modal>
  );
}
