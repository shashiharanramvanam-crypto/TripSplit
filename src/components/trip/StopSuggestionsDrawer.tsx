import React, { useEffect, useState } from 'react';
import { Compass, Utensils, Lightbulb, Clock } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { fetchStopSuggestions } from '../../lib/api/tripService';
import type { Stop, StopSuggestion, TravelMode } from '../../types/trip';

interface StopSuggestionsDrawerProps {
  open: boolean;
  onClose: () => void;
  stop: Stop | null;
  nextStopName?: string;
  travelMode?: TravelMode;
}

export function StopSuggestionsDrawer({
  open,
  onClose,
  stop,
  nextStopName,
  travelMode,
}: StopSuggestionsDrawerProps) {
  const [data, setData] = useState<StopSuggestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !stop) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);

    fetchStopSuggestions({
      stopName: stop.name,
      nextStopName,
      travelMode,
    })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load stop guide.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, stop, nextStopName, travelMode]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={stop ? `Explore ${stop.name}` : 'Stop Guide'}
      subtitle={
        data
          ? data.source === 'gemini'
            ? 'AI-generated travel guide · For planning inspiration only'
            : 'Curated group travel guide · Instant offline-ready recommendations'
          : 'Loading places to visit, local food, and logistics...'
      }
    >
      {loading && (
        <div className="space-y-4 animate-pulse">
          <div className="h-4 w-40 bg-slate-200 dark:bg-neutral-900 rounded" />
          <div className="space-y-2">
            <div className="h-3.5 w-full bg-slate-100 dark:bg-neutral-900/70 rounded" />
            <div className="h-3.5 w-5/6 bg-slate-100 dark:bg-neutral-900/70 rounded" />
            <div className="h-3.5 w-4/6 bg-slate-100 dark:bg-neutral-900/70 rounded" />
          </div>
          <div className="h-4 w-32 bg-slate-200 dark:bg-neutral-900 rounded pt-2" />
          <div className="h-16 w-full bg-slate-100 dark:bg-neutral-900/70 rounded-lg" />
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-lg p-3">
          {error}
        </p>
      )}

      {data && (
        <div className="space-y-5">
          {data.estimatedTravelTime && (
            <div className="flex items-start gap-2.5 p-3.5 bg-indigo-50/70 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900/70 rounded-xl text-xs text-indigo-950 dark:text-indigo-200 leading-relaxed">
              <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{data.estimatedTravelTime}</span>
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-neutral-100 flex items-center gap-1.5 mb-2.5">
              <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Places to visit
            </h3>
            <ul className="space-y-2 text-sm text-slate-700 dark:text-neutral-300">
              {data.placesToVisit.map((place, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono-num text-xs text-slate-400 dark:text-neutral-500 mt-0.5">0{i + 1}.</span>
                  <span>{place}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-neutral-800">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-neutral-100 flex items-center gap-1.5 mb-2.5">
              <Utensils className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Local food to try
            </h3>
            <ul className="space-y-2 text-sm text-slate-700 dark:text-neutral-300">
              {data.localFood.map((food, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-slate-400 dark:text-neutral-500" aria-hidden="true">·</span>
                  <span>{food}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-neutral-800">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-neutral-100 flex items-center gap-1.5 mb-1.5">
              <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              Group travel tip
            </h3>
            <p className="text-sm text-slate-600 dark:text-neutral-400 leading-relaxed">{data.travelTip}</p>
          </div>
        </div>
      )}
    </Modal>
  );
}
