import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { TRAVEL_MODES, type RouteLeg, type Stop } from '../../types/trip';

interface RouteMapProps {
  stops: Stop[];
  legs: RouteLeg[];
}

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors';

export function RouteMap({ stops, legs }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const geocodedStops = stops.filter(
    (s): s is Stop & { lat: number; lng: number } =>
      typeof s.lat === 'number' && typeof s.lng === 'number'
  );

  useEffect(() => {
    if (!containerRef.current || geocodedStops.length === 0) return;

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        scrollWheelZoom: false,
        attributionControl: true,
      });

      L.tileLayer(OSM_TILE_URL, {
        attribution: OSM_ATTRIBUTION,
        maxZoom: 18,
      }).addTo(mapRef.current);

      layerGroupRef.current = L.layerGroup().addTo(mapRef.current);
    }

    const map = mapRef.current;
    const group = layerGroupRef.current!;
    group.clearLayers();

    const stopById = new Map(stops.map((s) => [s.id, s]));
    const modeColor = new Map(TRAVEL_MODES.map((m) => [m.value, m.color]));
    const modeLabel = new Map(TRAVEL_MODES.map((m) => [m.value, m.label]));

    // Draw color-coded leg polylines
    for (const leg of legs) {
      const from = stopById.get(leg.fromStopId);
      const to = stopById.get(leg.toStopId);
      if (
        from &&
        to &&
        typeof from.lat === 'number' &&
        typeof from.lng === 'number' &&
        typeof to.lat === 'number' &&
        typeof to.lng === 'number'
      ) {
        const color = modeColor.get(leg.travelMode) ?? '#4F46E5';
        const line = L.polyline(
          [
            [from.lat, from.lng],
            [to.lat, to.lng],
          ],
          {
            color,
            weight: 4,
            opacity: 0.9,
            dashArray: leg.travelMode === 'flight' ? '6 8' : leg.travelMode === 'train' ? '10 4' : undefined,
          }
        );
        line.bindTooltip(
          `${from.name} → ${to.name} (${modeLabel.get(leg.travelMode) ?? leg.travelMode})`,
          { sticky: true }
        );
        line.addTo(group);
      }
    }

    // Draw numbered markers
    const latLngs: L.LatLngExpression[] = [];
    for (const stop of geocodedStops) {
      latLngs.push([stop.lat, stop.lng]);
      const bg =
        stop.stopType === 'origin'
          ? '#059669'
          : stop.stopType === 'destination'
            ? '#4F46E5'
            : '#1E293B';

      const icon = L.divIcon({
        className: 'tripsplit-map-pin',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};color:#ffffff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);font-family:'JetBrains Mono',monospace;">${stop.orderIndex + 1}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([stop.lat, stop.lng], { icon });
      marker.bindPopup(
        `<div style="font-size:13px;line-height:1.4;">
          <strong>${stop.orderIndex + 1}. ${stop.name}</strong><br/>
          <span style="color:#94A3B8;font-size:11px;">${stop.durationText || stop.stopType}</span>
        </div>`
      );
      marker.addTo(group);
    }

    if (latLngs.length === 1) {
      map.setView(latLngs[0], 10);
    } else if (latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 11 });
    }

    const timer = setTimeout(() => {
      if (mapRef.current && containerRef.current) {
        mapRef.current.invalidateSize();
      }
    }, 120);

    return () => {
      clearTimeout(timer);
    };
  }, [stops, legs, geocodedStops]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  if (geocodedStops.length === 0) {
    return (
      <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-6 text-center text-sm text-slate-500 dark:text-neutral-400">
        Add recognized city names to plot your multi-stop route on the interactive map.
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
          Interactive Route Map ({geocodedStops.length}/{stops.length} stops plotted)
        </span>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-neutral-400">
          {TRAVEL_MODES.slice(0, 4).map((m) => (
            <span key={m.value} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-3 h-0.5 rounded-full"
                style={{ backgroundColor: m.color }}
                aria-hidden="true"
              />
              {m.label.split(' ')[0]}
            </span>
          ))}
        </div>
      </div>
      <div ref={containerRef} className="w-full h-72 sm:h-80 lg:h-[440px] bg-slate-100 dark:bg-black" />
    </div>
  );
}
