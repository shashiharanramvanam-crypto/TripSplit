import React from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { useTheme } from '../../lib/theme/ThemeContext';
import { GMP_ATTRIBUTION_ID, getGoogleMapsApiKey } from '../../lib/maps/quota';

interface MapPinPickerProps {
  lat: number | null;
  lng: number | null;
  onChangeCoords: (coords: { lat: number; lng: number }) => void;
}

const DEFAULT_CENTER = { lat: 22.9734, lng: 78.6569 }; // Geographic center of India

export function MapPinPicker({ lat, lng, onChangeCoords }: MapPinPickerProps) {
  const { theme } = useTheme();
  const hasKey = Boolean(getGoogleMapsApiKey());

  const hasCoords =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng);

  const center = hasCoords ? { lat: lat!, lng: lng! } : DEFAULT_CENTER;

  if (!hasKey) {
    return (
      <p className="text-xs text-slate-500 dark:text-neutral-400">
        Google Maps API key not configured.
      </p>
    );
  }

  const handleMapClick = (e: MapMouseEvent) => {
    const ll = e.detail.latLng;
    if (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lng)) {
      onChangeCoords({
        lat: Number(ll.lat.toFixed(6)),
        lng: Number(ll.lng.toFixed(6)),
      });
    }
  };

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-neutral-800">
      <div className="px-3 py-2 bg-slate-50 dark:bg-neutral-900/70 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between text-[11px] text-slate-600 dark:text-neutral-400">
        <span>Click anywhere on the map to drop or adjust the pin</span>
        {hasCoords && (
          <span className="font-mono-num text-emerald-700 dark:text-emerald-400 font-medium">
            {lat!.toFixed(4)}, {lng!.toFixed(4)}
          </span>
        )}
      </div>
      <div className="w-full h-52 bg-slate-100 dark:bg-black">
        <GoogleMap
          key={`picker-${theme}`}
          mapId="DEMO_MAP_ID"
          defaultCenter={center}
          defaultZoom={hasCoords ? 11 : 4}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={false}
          colorScheme={theme === 'dark' ? 'DARK' : 'LIGHT'}
          internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
          onClick={handleMapClick}
        >
          {hasCoords && (
            <AdvancedMarker
              position={{ lat: lat!, lng: lng! }}
              draggable
              onDragEnd={(e) => {
                const pos = e.latLng;
                if (pos) {
                  onChangeCoords({
                    lat: Number(pos.lat().toFixed(6)),
                    lng: Number(pos.lng().toFixed(6)),
                  });
                }
              }}
            >
              <div className="w-6 h-6 rounded-full bg-indigo-600 border-2 border-white shadow-md flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-white" />
              </div>
            </AdvancedMarker>
          )}
        </GoogleMap>
      </div>
    </div>
  );
}
