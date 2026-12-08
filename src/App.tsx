import React, { useCallback, useEffect, useState } from 'react';
import { ToastProvider } from './components/ui/Toast';
import { ThemeProvider } from './lib/theme/ThemeContext';
import { LandingPage } from './components/landing/LandingPage';
import { TripWorkspace } from './components/trip/TripWorkspace';
import { DEMO_JOIN_CODE } from './lib/demo/rajasthanSeed';

function parseTripCodeFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    return DEMO_JOIN_CODE;
  }
  const match = /^\/trip\/([A-Za-z0-9_-]+)\/?$/i.exec(window.location.pathname);
  return match ? match[1].toUpperCase() : null;
}

export default function App() {
  const [activeJoinCode, setActiveJoinCode] = useState<string | null>(() =>
    parseTripCodeFromLocation()
  );

  useEffect(() => {
    const handlePopState = () => {
      setActiveJoinCode(parseTripCodeFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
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

  return (
    <ThemeProvider>
      <ToastProvider>
        {activeJoinCode ? (
          <TripWorkspace joinCode={activeJoinCode} onGoHome={navigateHome} />
        ) : (
          <LandingPage onNavigateTrip={navigateToTrip} />
        )}
      </ToastProvider>
    </ThemeProvider>
  );
}
