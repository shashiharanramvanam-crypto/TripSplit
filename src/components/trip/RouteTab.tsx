import React, { useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Pencil,
  Trash2,
  Plus,
  Compass,
  Map as MapIcon,
  Car,
  Bus,
  TrainFront,
  Plane,
  Bike,
  Footprints,
} from 'lucide-react';
import { RouteMap } from './RouteMap';
import { StopModal } from './StopModal';
import { StopSuggestionsDrawer } from './StopSuggestionsDrawer';
import {
  deleteStopAtomic,
  insertStopAtomic,
  reorderStopsAtomic,
  RouteConflictError,
  updateLegMode,
  updateStopDetails,
} from '../../lib/api/tripService';
import { useToast } from '../ui/Toast';
import { TRAVEL_MODES, type Stop, type TravelMode, type TripBundle } from '../../types/trip';

interface RouteTabProps {
  bundle: TripBundle;
  onBundleChange: (next: TripBundle) => void;
  onRefresh: () => Promise<void>;
}

function TravelModeIcon({ mode }: { mode: TravelMode }) {
  switch (mode) {
    case 'car':
      return <Car className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'bus':
      return <Bus className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'train':
      return <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'flight':
      return <Plane className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'bike':
      return <Bike className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'walk':
      return <Footprints className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

function formatShortDateTime(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  });
}

export function RouteTab({ bundle, onBundleChange, onRefresh }: RouteTabProps) {
  const { showToast } = useToast();
  const isClosed = bundle.trip.status === 'closed';

  const [showMap, setShowMap] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Stop modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'insert' | 'edit'>('insert');
  const [editingStop, setEditingStop] = useState<Stop | null>(null);
  const [insertAfterIndex, setInsertAfterIndex] = useState<number>(bundle.stops.length - 1);

  // Suggestions drawer state
  const [suggestStop, setSuggestStop] = useState<Stop | null>(null);

  const legByPair = new Map(
    bundle.legs.map((l) => [`${l.fromStopId}->${l.toStopId}`, l])
  );

  const handleMutationError = async (err: unknown) => {
    if (err instanceof RouteConflictError) {
      showToast(err.message, 'info');
      await onRefresh();
    } else {
      showToast(err instanceof Error ? err.message : 'Unable to update route.', 'error');
    }
  };

  const openInsertBetween = (afterIdx: number) => {
    setModalMode('insert');
    setEditingStop(null);
    setInsertAfterIndex(afterIdx);
    setModalOpen(true);
  };

  const openEditStop = (stop: Stop) => {
    setModalMode('edit');
    setEditingStop(stop);
    setModalOpen(true);
  };

  const handleMoveStop = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= bundle.stops.length) return;
    const ids = bundle.stops.map((s) => s.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setBusyId(bundle.stops[index].id);
    try {
      const updated = await reorderStopsAtomic(bundle.trip.id, bundle.trip.routeVersion, ids);
      onBundleChange(updated);
      showToast('Route order updated for everyone.', 'success');
    } catch (err) {
      await handleMutationError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteStop = async (stop: Stop) => {
    if (bundle.stops.length <= 2) {
      showToast('A trip route needs at least an origin and a destination.', 'info');
      return;
    }
    setBusyId(stop.id);
    try {
      const updated = await deleteStopAtomic(bundle.trip.id, bundle.trip.routeVersion, stop.id);
      onBundleChange(updated);
      showToast(`Removed ${stop.name} from route.`, 'success');
    } catch (err) {
      await handleMutationError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleChangeLegMode = async (legId: string, nextMode: TravelMode) => {
    setBusyId(legId);
    try {
      const updated = await updateLegMode(bundle.trip.id, legId, nextMode);
      onBundleChange(updated);
      const label = TRAVEL_MODES.find((m) => m.value === nextMode)?.label ?? nextMode;
      showToast(`Travel mode updated to ${label}.`, 'success');
    } catch (err) {
      await handleMutationError(err);
    } finally {
      setBusyId(null);
    }
  };

  const prevStopForModal =
    modalMode === 'insert' && insertAfterIndex >= 0
      ? bundle.stops[insertAfterIndex]?.name
      : undefined;
  const nextStopForModal =
    modalMode === 'insert' && insertAfterIndex + 1 < bundle.stops.length
      ? bundle.stops[insertAfterIndex + 1]?.name
      : undefined;

  const suggestStopIndex = suggestStop
    ? bundle.stops.findIndex((s) => s.id === suggestStop.id)
    : -1;
  const suggestNextStop =
    suggestStopIndex >= 0 && suggestStopIndex < bundle.stops.length - 1
      ? bundle.stops[suggestStopIndex + 1]
      : undefined;
  const suggestLeg =
    suggestStop && suggestNextStop
      ? legByPair.get(`${suggestStop.id}->${suggestNextStop.id}`)
      : undefined;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-neutral-100">
            Multi-stop route ({bundle.stops.length} stops · {bundle.legs.length} legs)
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Insert stops between any two cities, pick distinct travel modes per leg, or reorder anytime.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <MapIcon className="w-3.5 h-3.5" />
            {showMap ? 'Hide map' : 'Show map'}
          </button>

          {!isClosed && (
            <button
              type="button"
              onClick={() => openInsertBetween(bundle.stops.length - 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add stop at end
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Timeline + Interactive Map */}
      <div className={`grid grid-cols-1 ${showMap ? 'lg:grid-cols-12' : ''} gap-6 items-start`}>
        {/* Route Timeline */}
        <div className={showMap ? 'lg:col-span-7' : 'max-w-3xl'}>
          <div className="space-y-0">
            {bundle.stops.map((stop, idx) => {
              const nextStop = idx < bundle.stops.length - 1 ? bundle.stops[idx + 1] : null;
              const leg = nextStop ? legByPair.get(`${stop.id}->${nextStop.id}`) : null;
              const arrivalStr = formatShortDateTime(stop.arrivalAt);
              const departureStr = formatShortDateTime(stop.departureAt);
              const isBusy = busyId === stop.id;

              return (
                <div key={stop.id}>
                  {/* Stop Row Card */}
                  <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-4 sm:p-5 transition-colors hover:border-slate-300 dark:hover:border-neutral-700">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono-num shrink-0 mt-0.5 ${
                            stop.stopType === 'origin'
                              ? 'bg-emerald-600 text-white'
                              : stop.stopType === 'destination'
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-900 dark:bg-neutral-800 text-white'
                          }`}
                        >
                          {idx + 1}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-neutral-100">
                              {stop.name}
                            </h3>
                            <span className="text-xs text-slate-500 dark:text-neutral-400 capitalize">
                              · {stop.stopType === 'intermediate' ? `Stop ${idx}` : stop.stopType}
                            </span>
                            {stop.durationText && (
                              <span className="text-xs text-slate-500 dark:text-neutral-400">· {stop.durationText}</span>
                            )}
                          </div>

                          {(arrivalStr || departureStr) && (
                            <p className="text-xs font-mono-num text-slate-500 dark:text-neutral-400 mt-1">
                              {arrivalStr ? `Arrive ${arrivalStr}` : ''}
                              {arrivalStr && departureStr ? '  ·  ' : ''}
                              {departureStr ? `Depart ${departureStr}` : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Stop Actions */}
                      <div className="flex items-center gap-1 shrink-0 pl-10 sm:pl-0">
                        <button
                          type="button"
                          onClick={() => setSuggestStop(stop)}
                          aria-label={`Explore guide for ${stop.name}`}
                          title={`Explore ${stop.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Guide</span>
                        </button>

                        {!isClosed && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMoveStop(idx, -1)}
                              disabled={idx === 0 || isBusy}
                              aria-label={`Move ${stop.name} up`}
                              className="p-1.5 text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 hover:bg-slate-100 dark:hover:bg-neutral-900 disabled:opacity-30 rounded-lg transition-colors"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveStop(idx, 1)}
                              disabled={idx === bundle.stops.length - 1 || isBusy}
                              aria-label={`Move ${stop.name} down`}
                              className="p-1.5 text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 hover:bg-slate-100 dark:hover:bg-neutral-900 disabled:opacity-30 rounded-lg transition-colors"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditStop(stop)}
                              aria-label={`Edit ${stop.name}`}
                              className="p-1.5 text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 hover:bg-slate-100 dark:hover:bg-neutral-900 rounded-lg transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {bundle.stops.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleDeleteStop(stop)}
                                disabled={isBusy}
                                aria-label={`Remove ${stop.name}`}
                                className="p-1.5 text-slate-500 dark:text-neutral-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 disabled:opacity-40 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {stop.notes && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-neutral-300 mt-2.5 pl-10 leading-relaxed">
                        {stop.notes}
                      </p>
                    )}
                  </div>

                  {/* Journey Leg Connector + Travel Mode Selector + Insert Stop Between */}
                  {nextStop && leg && (
                    <div className="pl-7 sm:pl-8 py-2.5 relative">
                      <div
                        className="absolute left-[31px] sm:left-[35px] top-0 bottom-0 w-px bg-slate-300 dark:bg-neutral-800"
                        aria-hidden="true"
                      />
                      <div className="relative pl-5 flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 bg-slate-50 dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-lg px-2.5 py-1.5">
                          <span className="text-indigo-600 dark:text-indigo-400">
                            <TravelModeIcon mode={leg.travelMode} />
                          </span>
                          <label htmlFor={`leg-mode-${leg.id}`} className="sr-only">
                            Travel mode from {stop.name} to {nextStop.name}
                          </label>
                          <select
                            id={`leg-mode-${leg.id}`}
                            value={leg.travelMode}
                            disabled={isClosed || busyId === leg.id}
                            onChange={(e) =>
                              handleChangeLegMode(leg.id, e.target.value as TravelMode)
                            }
                            className="text-xs font-medium text-slate-800 dark:text-neutral-200 bg-transparent dark:bg-neutral-950 focus:outline-none cursor-pointer disabled:cursor-default"
                          >
                            {TRAVEL_MODES.map((m) => (
                              <option key={m.value} value={m.value}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                          <span className="text-[11px] text-slate-400 dark:text-neutral-500 hidden sm:inline">
                            {stop.name} → {nextStop.name}
                          </span>
                        </div>

                        {!isClosed && (
                          <button
                            type="button"
                            onClick={() => openInsertBetween(idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-neutral-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            Insert stop between
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Interactive Route Map */}
        {showMap && (
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <RouteMap stops={bundle.stops} legs={bundle.legs} />
          </div>
        )}
      </div>

      {/* Modals */}
      <StopModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        mode={modalMode}
        editingStop={editingStop}
        insertAfterIndex={insertAfterIndex}
        prevStopName={prevStopForModal}
        nextStopName={nextStopForModal}
        onSaveInsert={async (payload) => {
          try {
            const updated = await insertStopAtomic(bundle.trip.id, {
              expectedVersion: bundle.trip.routeVersion,
              ...payload,
            });
            onBundleChange(updated);
            showToast(`Added ${payload.name} to the shared route.`, 'success');
          } catch (err) {
            await handleMutationError(err);
            throw err;
          }
        }}
        onSaveEdit={async (stopId, patch) => {
          const updated = await updateStopDetails(bundle.trip.id, stopId, patch);
          onBundleChange(updated);
          showToast(`Updated ${patch.name}.`, 'success');
        }}
      />

      <StopSuggestionsDrawer
        open={Boolean(suggestStop)}
        onClose={() => setSuggestStop(null)}
        stop={suggestStop}
        nextStopName={suggestNextStop?.name}
        travelMode={suggestLeg?.travelMode}
        currencyCode={bundle.trip.baseCurrency}
      />
    </div>
  );
}
