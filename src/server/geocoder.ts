/**
 * Server-side Google Maps Platform Geocoding & Places Text Search helper.
 * Uses Places API (New) Text Search with Geocoding API v4 / REST fallback so any
 * town, village, station, or landmark worldwide resolves to accurate coordinates.
 *
 * Docs:
 * - https://developers.google.com/maps/documentation/places/web-service/text-search?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 * - https://developers.google.com/maps/documentation/geocoding/overview?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 */

import { lookupCityCoords } from './store.ts';

const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

export interface GeocodeResult {
  lat: number | null;
  lng: number | null;
  formattedAddress?: string;
  quotaExceeded?: boolean;
}

// Ephemeral in-memory cache (cleared on server restart; strictly within ToS 30-day caching limit)
const geocodeCache = new Map<string, { lat: number; lng: number; formattedAddress?: string }>();

function getServerMapsKey(): string | null {
  const key = (process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '').trim();
  if (!key || key === 'MY_GOOGLE_MAPS_API_KEY') return null;
  return key;
}

export async function geocodeLocationServer(query: string): Promise<GeocodeResult> {
  const trimmed = query.trim();
  if (!trimmed) return { lat: null, lng: null };

  const cacheKey = trimmed.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached) {
    return { lat: cached.lat, lng: cached.lng, formattedAddress: cached.formattedAddress };
  }

  // Fast local check for exact well-known demo cities (zero quota cost)
  const localExact = lookupCityCoords(trimmed);
  if (localExact.lat !== null && localExact.lng !== null) {
    return localExact;
  }

  const apiKey = getServerMapsKey();
  if (!apiKey) {
    return { lat: null, lng: null };
  }

  // 1. Primary: Places API (New) Text Search — handles towns, villages, landmarks, stations
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location',
        'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
      },
      body: JSON.stringify({
        textQuery: trimmed,
        maxResultCount: 1,
      }),
    });
    clearTimeout(timer);

    if (res.status === 429) {
      return { lat: null, lng: null, quotaExceeded: true };
    }

    if (res.ok) {
      const data = (await res.json()) as {
        places?: Array<{
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
        }>;
      };
      const first = data.places?.[0];
      const lat = first?.location?.latitude;
      const lng = first?.location?.longitude;
      if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
        const result = { lat, lng, formattedAddress: first?.formattedAddress };
        geocodeCache.set(cacheKey, result);
        return result;
      }
    } else {
      const errBody = await res.json().catch(() => ({}));
      if (errBody?.error?.status === 'RESOURCE_EXHAUSTED') {
        return { lat: null, lng: null, quotaExceeded: true };
      }
    }
  } catch {
    // Fall through to Geocoding API
  }

  // 2. Fallback: Geocoding API REST (unstructured address/town lookup)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(trimmed)}&key=${encodeURIComponent(apiKey)}`,
      {
        signal: controller.signal,
        headers: {
          'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
        },
      }
    );
    clearTimeout(timer);

    if (res.status === 429) {
      return { lat: null, lng: null, quotaExceeded: true };
    }

    if (res.ok) {
      const data = (await res.json()) as {
        status?: string;
        results?: Array<{
          formatted_address?: string;
          geometry?: { location?: { lat?: number; lng?: number } };
        }>;
      };
      if (data.status === 'OVER_QUERY_LIMIT') {
        return { lat: null, lng: null, quotaExceeded: true };
      }
      const first = data.results?.[0];
      const lat = first?.geometry?.location?.lat;
      const lng = first?.geometry?.location?.lng;
      if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
        const result = { lat, lng, formattedAddress: first?.formatted_address };
        geocodeCache.set(cacheKey, result);
        return result;
      }
    }
  } catch {
    // Graceful null fallback
  }

  return { lat: null, lng: null };
}
