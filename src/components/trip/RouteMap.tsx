/**
 * Interactive Multi-Stop Route Map powered by Google Maps Platform (@vis.gl/react-google-maps).
 * - Uses AdvancedMarker + InfoWindow (zero legacy google.maps.Marker)
 * - Uses Route.computeRoutes() via useMapsLibrary('routes') on demand for real road curves (zero legacy DirectionsService)
 * - Uses native colorScheme ('DARK' | 'LIGHT') synchronized with app theme
 *
 * Docs:
 * - https://developers.google.com/maps/documentation/javascript/advanced-markers/overview?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 * - https://developers.google.com/maps/documentation/javascript/routes?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Route as RouteIcon, Loader2 } from 'lucide-react';
import { useTheme } from '../../lib/theme/ThemeContext';
import {
  GMP_ATTRIBUTION_ID,
  getGoogleMapsApiKey,
  isMapsQuotaError,
  notifyMapsQuotaExceeded,
} from '../../lib/maps/quota';
import { TRAVEL_MODES, type RouteLeg, type Stop } from '../../types/trip';

interface RouteMapProps {
  stops: Stop[];
  legs: RouteLeg[];
}

type GeocodedStop = Stop & { lat: number; lng: number };

const MODE_COLORS: Record<string, string> = Object.fromEntries(
  TRAVEL_MODES.map((m) => [m.value, m.color])
);

function StopPinMarker({
  stop,
  isOpen,
  onToggle,
}: {
  stop: GeocodedStop;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const bg =
    stop.stopType === 'origin'
      ? '#059669'
      : stop.stopType === 'destination'
        ? '#4F46E5'
        : '#171717';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: stop.lat, lng: stop.lng }}
        title={`${stop.orderIndex + 1}. ${stop.name}`}
        onClick={onToggle}
      >
        <div
          style={{ backgroundColor: bg }}
          className="w-7 h-7 rounded-full text-white font-bold text-xs font-mono-num flex items-center justify-center border-2 border-white shadow-md cursor-pointer transition-transform hover:scale-110"
        >
          {stop.orderIndex + 1}
        </div>
      </AdvancedMarker>

      {isOpen && marker && (
        <InfoWindow
          anchor={marker}
          onCloseClick={onToggle}
          maxWidth={250}
          headerContent={
            <span className="text-sm font-semibold text-slate-900 dark:text-neutral-100 leading-tight pr-2">
              {stop.orderIndex + 1}. {stop.name}
            </span>
          }
        >
          <div className="text-slate-900 dark:text-neutral-100 pt-0.5 space-y-1">
            <p className="text-xs text-slate-600 dark:text-neutral-400 capitalize">
              {stop.durationText || stop.stopType}
            </p>
            {stop.notes && (
              <p className="text-xs text-slate-700 dark:text-neutral-300 leading-snug line-clamp-3">
                {stop.notes}
              </p>
            )}
            <p className="text-[10px] font-mono-num text-slate-400 dark:text-neutral-500">
              {stop.lat.toFixed(4)}, {stop.lng.toFixed(4)}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

/**
 * Renders leg polylines and keeps the viewport fitted to all geocoded stops.
 * Stores all imperative google.maps.Polyline instances in useRef (never useState).
 */
function RouteOverlays({
  stops,
  legs,
  showRoadRoutes,
  onRoadSummary,
  onRoadLoading,
}: {
  stops: GeocodedStop[];
  legs: RouteLeg[];
  showRoadRoutes: boolean;
  onRoadSummary: (summary: string | null) => void;
  onRoadLoading: (loading: boolean) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const roadPathsCacheRef = useRef<
    Record<string, { path: google.maps.LatLngLiteral[]; distanceMeters: number; durationSec: number }>
  >({});
  const lastComputedKeyRef = useRef<string | null>(null);
  const onRoadSummaryRef = useRef(onRoadSummary);
  const onRoadLoadingRef = useRef(onRoadLoading);

  useEffect(() => {
    onRoadSummaryRef.current = onRoadSummary;
    onRoadLoadingRef.current = onRoadLoading;
  });

  // Primitive keys so effects never loop on fresh array/object references
  const stopsKey = stops.map((s) => `${s.id}:${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join('|');
  const legsKey = legs.map((l) => `${l.id}:${l.fromStopId}->${l.toStopId}:${l.travelMode}`).join('|');

  // Keep latest stops/legs in refs for effect body
  const stopsRef = useRef(stops);
  const legsRef = useRef(legs);
  stopsRef.current = stops;
  legsRef.current = legs;

  // 1. Auto-fit camera bounds whenever stop coordinates change
  useEffect(() => {
    if (!map || stopsRef.current.length === 0) return;
    const currentStops = stopsRef.current;
    if (currentStops.length === 1) {
      map.setCenter({ lat: currentStops[0].lat, lng: currentStops[0].lng });
      map.setZoom(11);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const s of currentStops) {
      bounds.extend({ lat: s.lat, lng: s.lng });
    }
    map.fitBounds(bounds, 48);
  }, [map, stopsKey]);

  // 2. Render mode-colored polylines (and optionally upgrade Car/Bus legs via Route.computeRoutes)
  useEffect(() => {
    if (!map) return;

    const clearLines = () => {
      for (const line of polylinesRef.current) {
        line.setMap(null);
      }
      polylinesRef.current = [];
    };

    const drawAllLegs = () => {
      clearLines();
      const byId: Record<string, GeocodedStop> = {};
      for (const s of stopsRef.current) {
        byId[s.id] = s;
      }

      for (const leg of legsRef.current) {
        const from = byId[leg.fromStopId];
        const to = byId[leg.toStopId];
        if (!from || !to) continue;

        const color = MODE_COLORS[leg.travelMode] ?? '#4F46E5';
        const cacheKey = `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}:${leg.travelMode}`;
        const cachedRoad = showRoadRoutes ? roadPathsCacheRef.current[cacheKey] : undefined;

        const isDashed = leg.travelMode === 'flight' || leg.travelMode === 'train';
        const line = new google.maps.Polyline({
          path: cachedRoad
            ? cachedRoad.path
            : [
                { lat: from.lat, lng: from.lng },
                { lat: to.lat, lng: to.lng },
              ],
          geodesic: !cachedRoad,
          strokeColor: color,
          strokeOpacity: isDashed ? 0 : 0.9,
          strokeWeight: cachedRoad ? 4.5 : 3.5,
          icons: isDashed
            ? [
                {
                  icon: {
                    path: 'M 0,-1 0,1',
                    strokeOpacity: 0.95,
                    strokeColor: color,
                    scale: leg.travelMode === 'flight' ? 3 : 3.5,
                  },
                  offset: '0',
                  repeat: leg.travelMode === 'flight' ? '14px' : '12px',
                },
              ]
            : undefined,
          map,
        });
        polylinesRef.current.push(line);
      }
    };

    drawAllLegs();

    if (!showRoadRoutes) {
      onRoadSummaryRef.current(null);
      onRoadLoadingRef.current(false);
      return clearLines;
    }

    if (!routesLib) {
      return clearLines;
    }

    const requestKey = `${stopsKey}::${legsKey}`;
    if (lastComputedKeyRef.current === requestKey) {
      // Already computed or attempted for this exact route — summarize cached totals
      const byId: Record<string, GeocodedStop> = {};
      for (const s of stopsRef.current) byId[s.id] = s;
      let totalMeters = 0;
      let totalSec = 0;
      let count = 0;
      for (const leg of legsRef.current) {
        const from = byId[leg.fromStopId];
        const to = byId[leg.toStopId];
        if (!from || !to) continue;
        const k = `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}:${leg.travelMode}`;
        const c = roadPathsCacheRef.current[k];
        if (c) {
          totalMeters += c.distanceMeters;
          totalSec += c.durationSec;
          count++;
        }
      }
      if (count > 0) {
        const km = Math.round(totalMeters / 1000);
        const hrs = Math.floor(totalSec / 3600);
        const mins = Math.round((totalSec % 3600) / 60);
        onRoadSummaryRef.current(`Road legs: ~${km.toLocaleString()} km (${hrs}h ${mins}m)`);
      }
      return clearLines;
    }

    let cancelled = false;
    lastComputedKeyRef.current = requestKey;
    onRoadLoadingRef.current(true);

    const computeRoadLegs = async () => {
      const byId: Record<string, GeocodedStop> = {};
      for (const s of stopsRef.current) byId[s.id] = s;

      type ComputeRoutesRequest = {
        origin: { lat: number; lng: number };
        destination: { lat: number; lng: number };
        travelMode: 'DRIVING' | 'WALKING';
        fields: string[];
      };
      type RoutesLibraryWithRoute = {
        Route?: {
          computeRoutes?: (req: ComputeRoutesRequest) => Promise<{
            routes?: Array<{
              path?: google.maps.LatLngLiteral[] | google.maps.LatLng[];
              distanceMeters?: number;
              durationMillis?: number;
            }>;
          }>;
        };
      };
      const RouteClass = (routesLib as unknown as RoutesLibraryWithRoute).Route;
      if (!RouteClass || typeof RouteClass.computeRoutes !== 'function') {
        onRoadLoadingRef.current(false);
        return;
      }

      let totalMeters = 0;
      let totalSec = 0;
      let computedCount = 0;

      for (const leg of legsRef.current) {
        if (cancelled) return;
        if (leg.travelMode !== 'car' && leg.travelMode !== 'bus' && leg.travelMode !== 'walk') {
          continue;
        }
        const from = byId[leg.fromStopId];
        const to = byId[leg.toStopId];
        if (!from || !to) continue;

        const cacheKey = `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}:${leg.travelMode}`;
        const existing = roadPathsCacheRef.current[cacheKey];
        if (existing) {
          totalMeters += existing.distanceMeters;
          totalSec += existing.durationSec;
          computedCount++;
          continue;
        }

        try {
          const response = await RouteClass.computeRoutes({
            origin: { lat: from.lat, lng: from.lng },
            destination: { lat: to.lat, lng: to.lng },
            travelMode: leg.travelMode === 'walk' ? 'WALKING' : 'DRIVING',
            fields: ['path', 'distanceMeters', 'durationMillis'],
          });
          if (cancelled) return;

          const route = response?.routes?.[0];
          const rawPath: Array<google.maps.LatLng | google.maps.LatLngLiteral> | undefined =
            route?.path;
          if (Array.isArray(rawPath) && rawPath.length > 1) {
            const normalizedPath = rawPath.map((pt) => ({
              lat: typeof pt.lat === 'function' ? pt.lat() : Number(pt.lat),
              lng: typeof pt.lng === 'function' ? pt.lng() : Number(pt.lng),
            }));
            const dist = Number(route?.distanceMeters ?? 0);
            const durSec = Math.round(Number(route?.durationMillis ?? 0) / 1000);
            roadPathsCacheRef.current[cacheKey] = {
              path: normalizedPath,
              distanceMeters: dist,
              durationSec: durSec,
            };
            totalMeters += dist;
            totalSec += durSec;
            computedCount++;
          }
        } catch (err) {
          if (isMapsQuotaError(err)) {
            notifyMapsQuotaExceeded();
            break; // Never keep hammering quota-exhausted API
          }
        }
      }

      if (!cancelled) {
        drawAllLegs();
        onRoadLoadingRef.current(false);
        if (computedCount > 0) {
          const km = Math.round(totalMeters / 1000);
          const hrs = Math.floor(totalSec / 3600);
          const mins = Math.round((totalSec % 3600) / 60);
          onRoadSummaryRef.current(`Road legs: ~${km.toLocaleString()} km (${hrs}h ${mins}m)`);
        } else {
          onRoadSummaryRef.current(null);
        }
      }
    };

    void computeRoadLegs();

    return () => {
      cancelled = true;
      clearLines();
    };
  }, [map, routesLib, stopsKey, legsKey, showRoadRoutes]);

  return null;
}

export function RouteMap({ stops, legs }: RouteMapProps) {
  const { theme } = useTheme();
  const [openStopId, setOpenStopId] = useState<string | null>(null);
  const [showRoadRoutes, setShowRoadRoutes] = useState(false);
  const [roadLoading, setRoadLoading] = useState(false);
  const [roadSummary, setRoadSummary] = useState<string | null>(null);

  const hasApiKey = Boolean(getGoogleMapsApiKey());

  const geocodedStops = useMemo(
    () =>
      stops.filter(
        (s): s is GeocodedStop =>
          typeof s.lat === 'number' &&
          typeof s.lng === 'number' &&
          Number.isFinite(s.lat) &&
          Number.isFinite(s.lng)
      ),
    [stops]
  );

  const defaultCenter = useMemo(() => {
    if (geocodedStops.length > 0) {
      return { lat: geocodedStops[0].lat, lng: geocodedStops[0].lng };
    }
    return { lat: 26.9124, lng: 75.7873 };
  }, [geocodedStops]);

  const hasRoadLegs = legs.some(
    (l) => l.travelMode === 'car' || l.travelMode === 'bus' || l.travelMode === 'walk'
  );

  if (geocodedStops.length === 0) {
    return (
      <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-6 text-center text-sm text-slate-500 dark:text-neutral-400">
        Search any city, town, village, or drop a map pin when adding stops to plot your route on Google Maps.
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-xs font-semibold text-slate-900 dark:text-neutral-100 block">
            Interactive Route Map ({geocodedStops.length}/{stops.length} stops plotted)
          </span>
          {roadSummary && (
            <span className="text-[11px] font-mono-num text-indigo-600 dark:text-indigo-400">
              {roadSummary}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasApiKey && hasRoadLegs && geocodedStops.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowRoadRoutes((v) => !v)}
              disabled={roadLoading}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                showRoadRoutes
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-neutral-900 text-slate-700 dark:text-neutral-300 border-slate-200 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800'
              }`}
            >
              {roadLoading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RouteIcon className="w-3 h-3" />
              )}
              {showRoadRoutes ? 'Road routes on' : 'Show road routes'}
            </button>
          )}

          <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500 dark:text-neutral-400">
            {TRAVEL_MODES.slice(0, 4).map((m) => (
              <span key={m.value} className="inline-flex items-center gap-1">
                <span
                  className="inline-block w-2.5 h-0.5 rounded-full"
                  style={{ backgroundColor: m.color }}
                  aria-hidden="true"
                />
                {m.label.split(' ')[0]}
              </span>
            ))}
          </div>
        </div>
      </div>

      {hasApiKey ? (
        <div className="w-full h-72 sm:h-80 lg:h-[440px] bg-slate-100 dark:bg-black">
          <GoogleMap
            key={`route-gmap-${theme}`}
            mapId="DEMO_MAP_ID"
            defaultCenter={defaultCenter}
            defaultZoom={6}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            colorScheme={theme === 'dark' ? 'DARK' : 'LIGHT'}
            internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
          >
            {geocodedStops.map((stop) => (
              <StopPinMarker
                key={stop.id}
                stop={stop}
                isOpen={openStopId === stop.id}
                onToggle={() => setOpenStopId((prev) => (prev === stop.id ? null : stop.id))}
              />
            ))}
            <RouteOverlays
              stops={geocodedStops}
              legs={legs}
              showRoadRoutes={showRoadRoutes}
              onRoadSummary={setRoadSummary}
              onRoadLoading={setRoadLoading}
            />
          </GoogleMap>
        </div>
      ) : (
        <div className="w-full h-72 flex items-center justify-center p-6 text-center text-sm text-slate-500 dark:text-neutral-400 bg-slate-50 dark:bg-black">
          Google Maps API key is not configured. Enable Google Maps Platform to view the interactive route map.
        </div>
      )}
    </div>
  );
}
