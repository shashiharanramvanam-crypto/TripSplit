import { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { ToastProvider } from './components/ui/Toast';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SkipLink } from './components/ui/SkipLink';
import { ThemeProvider } from './lib/theme/ThemeContext';
import { AuthProvider, useAuth } from './lib/auth/AuthContext';
import { AuthModal } from './components/auth/AuthModal';
import { LandingPage } from './components/landing/LandingPage';
import { MyTripsDashboard } from './components/dashboard/MyTripsDashboard';
import { TripWorkspace } from './components/trip/TripWorkspace';
import { DEMO_JOIN_CODE } from './lib/demo/rajasthanSeed';
import { GMP_QUOTA_EVENT, getGoogleMapsApiKey } from './lib/maps/quota';

interface RouteTripState {
  joinCode: string | null;
  inviteToken: string | null;
}

function parseTripRouteFromLocation(): RouteTripState {
  if (typeof window === 'undefined') return { joinCode: null, inviteToken: null };
  const params = new URLSearchParams(window.location.search);
  const inviteToken = params.get('invite')?.trim() || null;
  if (params.get('autostart') === '1') {
    return { joinCode: DEMO_JOIN_CODE, inviteToken: null };
  }
  const match = /^\/trip\/([A-Za-z0-9_-]+)\/?$/i.exec(window.location.pathname);
  return {
    joinCode: match ? match[1].toUpperCase() : null,
    inviteToken: match ? inviteToken : null,
  };
}

const MAPS_LIBRARIES = ['places', 'marker', 'routes'];

function AppShell() {
  const { isAuthenticated } = useAuth();
  const [routeState, setRouteState] = useState<RouteTripState>(() =>
    parseTripRouteFromLocation()
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handlePopState = () => {
      setRouteState(parseTripRouteFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener(GMP_QUOTA_EVENT, onQuotaExceeded);
    return () => window.removeEventListener(GMP_QUOTA_EVENT, onQuotaExceeded);
  }, []);

  const navigateToTrip = useCallback((joinCode: string, inviteToken?: string | null) => {
    const clean = joinCode.trim().toUpperCase();
    const cleanToken = inviteToken?.trim() || null;
    const qs = cleanToken ? `?invite=${encodeURIComponent(cleanToken)}` : '';
    const targetUrl = `/trip/${encodeURIComponent(clean)}${qs}`;
    if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }
    setRouteState({ joinCode: clean, inviteToken: cleanToken });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const navigateHome = useCallback(() => {
    if (window.location.pathname !== '/' || window.location.search !== '') {
      window.history.pushState({}, '', '/');
    }
    setRouteState({ joinCode: null, inviteToken: null });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  return (
    <>
      <SkipLink />

      {mapsQuotaExceeded && (
        <div
          role="status"
          className="bg-amber-50 dark:bg-amber-950/95 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 dark:text-amber-50 hover:text-amber-800 dark:hover:text-amber-200"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {routeState.joinCode ? (
        <ErrorBoundary fallbackTitle="Trip workspace encountered an error">
          <TripWorkspace
            joinCode={routeState.joinCode}
            inviteToken={routeState.inviteToken}
            onGoHome={navigateHome}
          />
        </ErrorBoundary>
      ) : isAuthenticated ? (
        <MyTripsDashboard onNavigateTrip={navigateToTrip} />
      ) : (
        <LandingPage onNavigateTrip={navigateToTrip} />
      )}

      <AuthModal />
    </>
  );
}

export default function App() {
  const mapsApiKey = getGoogleMapsApiKey();

  const content = (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );

  if (!mapsApiKey) {
    return content;
  }

  return (
    <APIProvider apiKey={mapsApiKey} libraries={MAPS_LIBRARIES} language="en">
      {content}
    </APIProvider>
  );
}
