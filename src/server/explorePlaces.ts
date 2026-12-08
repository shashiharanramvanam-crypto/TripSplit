/**
 * Server-side Google Maps Places API (New) Explore proxy.
 * Uses searchNearby (coordinate-first) with searchText fallback for small towns,
 * villages, or wider-area searches.
 *
 * Docs:
 * - https://developers.google.com/maps/documentation/places/web-service/nearby-search?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 * - https://developers.google.com/maps/documentation/places/web-service/text-search?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 */

import type { ExploreCategory, ExplorePlace, ExplorePlacesResponse } from '../types/trip.ts';
import { buildExploreCacheKey } from '../lib/explore/helpers.ts';

const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours ephemeral in-memory cache (strictly < 30-day ToS limit)

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.shortFormattedAddress',
  'places.rating',
  'places.userRatingCount',
  'places.priceLevel',
  'places.currentOpeningHours.openNow',
  'places.primaryTypeDisplayName',
  'places.editorialSummary',
  'places.googleMapsUri',
  'places.location',
].join(',');

interface CategoryConfig {
  includedTypes: string[];
  localRadiusMeters: number;
  widerRadiusMeters: number;
  textQueryTemplate: (stopName: string) => string;
}

const CATEGORY_CONFIG: Record<ExploreCategory, CategoryConfig> = {
  attractions: {
    includedTypes: [
      'tourist_attraction',
      'historical_landmark',
      'museum',
      'cultural_landmark',
      'national_park',
      'park',
    ],
    localRadiusMeters: 12000,
    widerRadiusMeters: 35000,
    textQueryTemplate: (s) => `top tourist attractions and landmarks in ${s}`,
  },
  food: {
    includedTypes: ['restaurant'],
    localRadiusMeters: 8000,
    widerRadiusMeters: 25000,
    textQueryTemplate: (s) => `best local restaurants and food in ${s}`,
  },
  cafes: {
    includedTypes: ['cafe', 'coffee_shop', 'bakery'],
    localRadiusMeters: 8000,
    widerRadiusMeters: 25000,
    textQueryTemplate: (s) => `best cafes and coffee shops in ${s}`,
  },
  stays: {
    includedTypes: ['hotel', 'resort_hotel', 'guest_house', 'lodging'],
    localRadiusMeters: 10000,
    widerRadiusMeters: 30000,
    textQueryTemplate: (s) => `best hotels and stays in ${s}`,
  },
};

interface RawPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  shortFormattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  currentOpeningHours?: { openNow?: boolean };
  primaryTypeDisplayName?: { text?: string };
  editorialSummary?: { text?: string };
  googleMapsUri?: string;
  location?: { latitude?: number; longitude?: number };
}

interface CacheEntry {
  expiresAt: number;
  response: ExplorePlacesResponse;
}

const exploreCache = new Map<string, CacheEntry>();

function getServerMapsKey(): string | null {
  const key = (
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
  if (!key || key === 'MY_GOOGLE_MAPS_API_KEY') return null;
  return key;
}

function normalizePlaces(rawList: RawPlace[] | undefined): ExplorePlace[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: ExplorePlace[] = [];

  for (const item of rawList) {
    const id = String(item.id ?? '').trim();
    const name = String(item.displayName?.text ?? '').trim();
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);

    const lat =
      typeof item.location?.latitude === 'number' && Number.isFinite(item.location.latitude)
        ? item.location.latitude
        : null;
    const lng =
      typeof item.location?.longitude === 'number' && Number.isFinite(item.location.longitude)
        ? item.location.longitude
        : null;

    const fallbackUri = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(id)}`;

    out.push({
      id,
      name,
      categoryLabel: item.primaryTypeDisplayName?.text?.trim() || null,
      address: item.shortFormattedAddress?.trim() || item.formattedAddress?.trim() || null,
      rating: typeof item.rating === 'number' && Number.isFinite(item.rating) ? item.rating : null,
      userRatingCount:
        typeof item.userRatingCount === 'number' && Number.isFinite(item.userRatingCount)
          ? item.userRatingCount
          : null,
      priceLevel: item.priceLevel ?? null,
      openNow:
        typeof item.currentOpeningHours?.openNow === 'boolean'
          ? item.currentOpeningHours.openNow
          : null,
      summary: item.editorialSummary?.text?.trim() || null,
      googleMapsUri: item.googleMapsUri?.trim() || fallbackUri,
      lat,
      lng,
    });
  }

  return out;
}

async function callPlacesEndpoint(
  url: string,
  apiKey: string,
  body: Record<string, unknown>
): Promise<{ places: ExplorePlace[]; quotaExceeded: boolean; ok: boolean }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': FIELD_MASK,
        'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
      },
      body: JSON.stringify(body),
    });

    if (res.status === 429) {
      return { places: [], quotaExceeded: true, ok: false };
    }

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: { status?: string } };
      if (errBody?.error?.status === 'RESOURCE_EXHAUSTED') {
        return { places: [], quotaExceeded: true, ok: false };
      }
      return { places: [], quotaExceeded: false, ok: false };
    }

    const data = (await res.json()) as { places?: RawPlace[] };
    return { places: normalizePlaces(data.places), quotaExceeded: false, ok: true };
  } catch {
    return { places: [], quotaExceeded: false, ok: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchExplorePlacesServer(params: {
  stopName: string;
  category: ExploreCategory;
  lat: number | null;
  lng: number | null;
  wider?: boolean;
}): Promise<ExplorePlacesResponse> {
  const stopName = params.stopName.trim();
  const category = params.category;
  const wider = Boolean(params.wider);
  const hasCoords =
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lng);

  const stopKey = hasCoords
    ? `${stopName}:${params.lat!.toFixed(3)},${params.lng!.toFixed(3)}`
    : stopName;
  const cacheKey = buildExploreCacheKey(stopKey, category, wider);
  const cached = exploreCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.response;
  }

  const apiKey = getServerMapsKey();
  if (!apiKey) {
    return {
      category,
      places: [],
      source: 'unavailable',
      widerUsed: wider,
      error: 'Google Maps Platform API key is not configured.',
    };
  }

  const cfg = CATEGORY_CONFIG[category];
  let places: ExplorePlace[] = [];
  let widerUsed = wider;

  // 1. Coordinate-first Nearby Search when coordinates exist and standard radius requested
  if (hasCoords && !wider) {
    const nearby = await callPlacesEndpoint(
      'https://places.googleapis.com/v1/places:searchNearby',
      apiKey,
      {
        includedTypes: cfg.includedTypes,
        maxResultCount: 12,
        rankPreference: 'POPULARITY',
        languageCode: 'en',
        locationRestriction: {
          circle: {
            center: { latitude: params.lat, longitude: params.lng },
            radius: cfg.localRadiusMeters,
          },
        },
      }
    );

    if (nearby.quotaExceeded) {
      return {
        category,
        places: [],
        source: 'unavailable',
        widerUsed: false,
        quotaExceeded: true,
      };
    }

    places = nearby.places;
  }

  // 2. Text Search fallback when wider search requested, coords missing, or remote town returned < 2 nearby results
  if (places.length < 2) {
    const textBody: Record<string, unknown> = {
      textQuery: cfg.textQueryTemplate(stopName),
      maxResultCount: 12,
      languageCode: 'en',
    };

    if (hasCoords) {
      textBody.locationBias = {
        circle: {
          center: { latitude: params.lat, longitude: params.lng },
          radius: wider ? cfg.widerRadiusMeters : cfg.localRadiusMeters,
        },
      };
    }

    const textRes = await callPlacesEndpoint(
      'https://places.googleapis.com/v1/places:searchText',
      apiKey,
      textBody
    );

    if (textRes.quotaExceeded) {
      return {
        category,
        places: [],
        source: 'unavailable',
        widerUsed: true,
        quotaExceeded: true,
      };
    }

    if (textRes.places.length > places.length) {
      places = textRes.places;
      if (wider) widerUsed = true;
    }
  }

  const response: ExplorePlacesResponse = {
    category,
    places,
    source: 'google_places',
    widerUsed,
  };

  exploreCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    response,
  });

  return response;
}
