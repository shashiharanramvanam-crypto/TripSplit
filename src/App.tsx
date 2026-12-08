import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { ToastProvider } from './components/ui/Toast';
import { ThemeProvider } from './lib/theme/ThemeContext';
import { LandingPage } from './components/landing/LandingPage';
import { TripWorkspace } from './components/trip/TripWorkspace';
import { DEMO_JOIN_CODE } from './lib/demo/rajasthanSeed';
import { GMP_QUOTA_EVENT, getGoogleMapsApiKey } from './lib/maps/quota';

function parseTripCodeFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    return DEMO_JOIN_CODE;
  }
  const match = /^\/trip\/([A-Za-z0-9_-]+)\/?$/i.exec(window.location.pathname);
  return match ? match[1].toUpperCase() : null;
}

const MAPS_LIBRARIES = ['places', 'marker', 'routes'];

export default function App() {
  const [activeJoinCode, setActiveJoinCode] = useState<string | null>(() =>
    parseTripCodeFromLocation()
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const mapsApiKey = getGoogleMapsApiKey();

  useEffect(() => {
    const handlePopState = () => {
      setActiveJoinCode(parseTripCodeFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener(GMP_QUOTA_EVENT, onQuotaExceeded);
    return () => window.removeEventListener(GMP_QUOTA_EVENT, onQuotaExceeded);
  }, []);

  const navigateToTrip = useCallback((joinCode: string) => {
    const clean = joinCode.trim().toUpperCase();
    const targetUrl = `/trip/${encodeURIComponent(clean)}`;
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }
    setActiveJoinCode(clean);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const navigateHome = useCallback(() => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setActiveJoinCode(null);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const content = (
    <ThemeProvider>
      <ToastProvider>
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 dark:bg-amber-950/95 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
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
        {activeJoinCode ? (
          <TripWorkspace joinCode={activeJoinCode} onGoHome={navigateHome} />
        ) : (
          <LandingPage onNavigateTrip={navigateToTrip} />
        )}
      </ToastProvider>
    </ThemeProvider>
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
