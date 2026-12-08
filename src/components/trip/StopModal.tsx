import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { geocodeStopBestEffort } from '../../lib/api/tripService';
import { TRAVEL_MODES, type Stop, type TravelMode } from '../../types/trip';

interface StopModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'insert' | 'edit';
  editingStop?: Stop | null;
  insertAfterIndex?: number;
  prevStopName?: string;
  nextStopName?: string;
  onSaveInsert: (payload: {
    insertAfterIndex: number;
    name: string;
    arrivalAt: string | null;
    departureAt: string | null;
    durationText: string;
    notes: string;
    modeBefore: TravelMode;
    modeAfter: TravelMode;
    lat: number | null;
    lng: number | null;
  }) => Promise<void>;
  onSaveEdit: (
    stopId: string,
    patch: {
      name: string;
      arrivalAt: string | null;
      departureAt: string | null;
      durationText: string;
      notes: string;
      lat?: number | null;
      lng?: number | null;
    }
  ) => Promise<void>;
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 16);
}

export function StopModal({
  open,
  onClose,
  mode,
  editingStop,
  insertAfterIndex = 0,
  prevStopName,
  nextStopName,
  onSaveInsert,
  onSaveEdit,
}: StopModalProps) {
  const [name, setName] = useState('');
  const [arrivalAt, setArrivalAt] = useState('');
  const [departureAt, setDepartureAt] = useState('');
  const [durationText, setDurationText] = useState('');
  const [notes, setNotes] = useState('');
  const [modeBefore, setModeBefore] = useState<TravelMode>('car');
  const [modeAfter, setModeAfter] = useState<TravelMode>('car');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (mode === 'edit' && editingStop) {
      setName(editingStop.name);
      setArrivalAt(toLocalDateTimeInput(editingStop.arrivalAt));
      setDepartureAt(toLocalDateTimeInput(editingStop.departureAt));
      setDurationText(editingStop.durationText);
      setNotes(editingStop.notes);
    } else {
      setName('');
      setArrivalAt('');
      setDepartureAt('');
      setDurationText('');
      setNotes('');
      setModeBefore('car');
      setModeAfter('car');
    }
  }, [open, mode, editingStop]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Stop name is required.');
      return;
    }

    setSaving(true);
    try {
      const arrivalIso = arrivalAt ? new Date(`${arrivalAt}:00.000Z`).toISOString() : null;
      const departureIso = departureAt ? new Date(`${departureAt}:00.000Z`).toISOString() : null;

      if (mode === 'edit' && editingStop) {
        let coords: { lat?: number | null; lng?: number | null } = {};
        if (editingStop.name.trim().toLowerCase() !== name.trim().toLowerCase()) {
          const geo = await geocodeStopBestEffort(name.trim());
          if (geo.lat !== null && geo.lng !== null) {
            coords = geo;
          }
        }
        await onSaveEdit(editingStop.id, {
          name: name.trim(),
          arrivalAt: arrivalIso,
          departureAt: departureIso,
          durationText: durationText.trim(),
          notes: notes.trim(),
          ...coords,
        });
      } else {
        const geo = await geocodeStopBestEffort(name.trim());
        await onSaveInsert({
          insertAfterIndex,
          name: name.trim(),
          arrivalAt: arrivalIso,
          departureAt: departureIso,
          durationText: durationText.trim(),
          notes: notes.trim(),
          modeBefore,
          modeAfter,
          lat: geo.lat,
          lng: geo.lng,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save stop.');
    } finally {
      setSaving(false);
    }
  };

  const title =
    mode === 'edit'
      ? `Edit stop: ${editingStop?.name ?? ''}`
      : prevStopName && nextStopName
        ? `Insert stop between ${prevStopName} & ${nextStopName}`
        : 'Add route stop';

  const fieldCls =
    'w-full px-3.5 py-2.5 text-sm bg-white dark:bg-black text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 border border-slate-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 dark:focus:border-indigo-400';

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="stop-name" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            Stop / city name
          </label>
          <input
            id="stop-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Chittorgarh, Jodhpur, Ajmer"
            className={fieldCls}
          />
        </div>

        {mode === 'insert' && (prevStopName || nextStopName) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-slate-50 dark:bg-neutral-900/60 border border-slate-200 dark:border-neutral-700 rounded-xl p-3.5">
            {prevStopName && (
              <div>
                <label htmlFor="stop-mode-before" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                  {prevStopName} → {name.trim() || 'New stop'}
                </label>
                <select
                  id="stop-mode-before"
                  value={modeBefore}
                  onChange={(e) => setModeBefore(e.target.value as TravelMode)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-black text-slate-900 dark:text-neutral-100 border border-slate-300 dark:border-neutral-700 rounded-lg"
                >
                  {TRAVEL_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {nextStopName && (
              <div>
                <label htmlFor="stop-mode-after" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                  {name.trim() || 'New stop'} → {nextStopName}
                </label>
                <select
                  id="stop-mode-after"
                  value={modeAfter}
                  onChange={(e) => setModeAfter(e.target.value as TravelMode)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-black text-slate-900 dark:text-neutral-100 border border-slate-300 dark:border-neutral-700 rounded-lg"
                >
                  {TRAVEL_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="stop-arrival" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
              Planned arrival (optional)
            </label>
            <input
              id="stop-arrival"
              type="datetime-local"
              value={arrivalAt}
              onChange={(e) => setArrivalAt(e.target.value)}
              className="w-full px-3 py-2 text-sm tabular-nums bg-white dark:bg-black text-slate-900 dark:text-neutral-100 border border-slate-300 dark:border-neutral-700 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="stop-departure" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
              Planned departure (optional)
            </label>
            <input
              id="stop-departure"
              type="datetime-local"
              value={departureAt}
              onChange={(e) => setDepartureAt(e.target.value)}
              className="w-full px-3 py-2 text-sm tabular-nums bg-white dark:bg-black text-slate-900 dark:text-neutral-100 border border-slate-300 dark:border-neutral-700 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label htmlFor="stop-duration" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            Duration of stay
          </label>
          <input
            id="stop-duration"
            type="text"
            value={durationText}
            onChange={(e) => setDurationText(e.target.value)}
            placeholder="e.g., 2 nights, 4 hrs, Half day"
            className={fieldCls}
          />
        </div>

        <div>
          <label htmlFor="stop-notes" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            Notes (bookings, pickup spot, sights)
          </label>
          <textarea
            id="stop-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Share hotel address, train coach numbers, or meetup notes with the group..."
            className={`${fieldCls} resize-none`}
          />
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg whitespace-nowrap"
          >
            {saving ? 'Saving stop...' : mode === 'edit' ? 'Save changes' : 'Add stop to route'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
