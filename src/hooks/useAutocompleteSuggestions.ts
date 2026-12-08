/**
 * Modern Places API (New) autocomplete hook using AutocompleteSuggestion +
 * AutocompleteSessionToken via @vis.gl/react-google-maps.
 *
 * Docs: https://developers.google.com/maps/documentation/javascript/place-autocomplete-data?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { isMapsQuotaError, notifyMapsQuotaExceeded } from '../lib/maps/quota';

export interface ResolvedPlace {
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
}

export interface UseAutocompleteSuggestionsReturn {
  suggestions: google.maps.places.AutocompleteSuggestion[];
  isLoading: boolean;
  error: Error | null;
  placesReady: boolean;
  retry: () => void;
  resetSession: () => void;
  selectSuggestion: (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => Promise<ResolvedPlace | null>;
  resolveByText: (text: string) => Promise<ResolvedPlace | null>;
}

export function useAutocompleteSuggestions(
  inputString: string,
  enabled = true
): UseAutocompleteSuggestionsReturn {
  const placesLib = useMapsLibrary('places');

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();

  useEffect(() => {
    if (!placesLib || !enabled) {
      setIsLoading(false);
      return;
    }

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions ?? []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          // Keep lastFetchedKeyRef latched — never auto-retry failed/rate-limited calls
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          if (isMapsQuotaError(err)) {
            notifyMapsQuotaExceeded();
          }
          setError(err instanceof Error ? err : new Error(String(err)));
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, enabled, trimmed, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  const selectSuggestion = useCallback(
    async (
      suggestion: google.maps.places.AutocompleteSuggestion
    ): Promise<ResolvedPlace | null> => {
      const prediction = suggestion.placePrediction;
      if (!prediction) return null;

      try {
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        // Session token is consumed by fetchFields — reset for next search
        sessionTokenRef.current = null;
        lastFetchedKeyRef.current = null;
        setSuggestions([]);

        const loc = place.location;
        if (!loc) return null;
        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

        const name =
          place.displayName ||
          prediction.mainText?.text ||
          prediction.text?.text ||
          '';

        return {
          name,
          formattedAddress: place.formattedAddress || prediction.text?.text || name,
          lat,
          lng,
        };
      } catch (err) {
        if (isMapsQuotaError(err)) {
          notifyMapsQuotaExceeded();
        }
        return null;
      }
    },
    []
  );

  const resolveByText = useCallback(
    async (text: string): Promise<ResolvedPlace | null> => {
      const query = text.trim();
      if (!placesLib || !query) return null;
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: query,
          fields: ['displayName', 'formattedAddress', 'location'],
          maxResultCount: 1,
        });
        const first = places?.[0];
        const loc = first?.location;
        if (!loc) return null;
        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

        return {
          name: first.displayName || query,
          formattedAddress: first.formattedAddress || query,
          lat,
          lng,
        };
      } catch (err) {
        if (isMapsQuotaError(err)) {
          notifyMapsQuotaExceeded();
        }
        return null;
      }
    },
    [placesLib]
  );

  return {
    suggestions,
    isLoading,
    error,
    placesReady: Boolean(placesLib),
    retry,
    resetSession,
    selectSuggestion,
    resolveByText,
  };
}
