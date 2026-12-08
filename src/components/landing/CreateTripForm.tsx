import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { createTrip } from '../../lib/api/tripService';
import { PlaceAutocompleteInput } from '../maps/PlaceAutocompleteInput';
import type { CurrencyCode, TripVisibility } from '../../types/trip';

interface CreateTripFormProps {
  defaultAdminName?: string;
  visibility?: TripVisibility;
  onCreated: (joinCode: string, tripId: string, adminMemberId: string) => void;
}

const CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP'];

export function CreateTripForm({
  defaultAdminName = '',
  visibility,
  onCreated,
}: CreateTripFormProps) {
  const today = new Date().toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [originCoords, setOriginCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });
  const [destination, setDestination] = useState('');
  const [destCoords, setDestCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(nextWeek);
  const [baseCurrency, setBaseCurrency] = useState<CurrencyCode>('INR');
  const [adminName, setAdminName] = useState(defaultAdminName);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (defaultAdminName && !adminName) {
      setAdminName(defaultAdminName);
    }
  }, [defaultAdminName, adminName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !origin.trim() || !destination.trim() || !adminName.trim()) {
      setError('Please fill in trip name, origin, destination, and your display name.');
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setError('End date must be on or after the start date.');
      return;
    }

    setSubmitting(true);
    try {
      const { bundle, adminMember } = await createTrip({
        name: name.trim(),
        origin: origin.trim(),
        destination: destination.trim(),
        originLat: originCoords.lat,
        originLng: originCoords.lng,
        destinationLat: destCoords.lat,
        destinationLng: destCoords.lng,
        startDate,
        endDate,
        baseCurrency,
        adminName: adminName.trim(),
        visibility,
      });
      onCreated(bundle.trip.joinCode, bundle.trip.id, adminMember.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create trip.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 text-sm bg-white dark:bg-black text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 border border-slate-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 dark:focus:border-indigo-400';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="create-trip-name" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
          Trip name
        </label>
        <input
          id="create-trip-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Himachal Road Trip"
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="create-origin" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            Origin (any city, town, or village)
          </label>
          <PlaceAutocompleteInput
            id="create-origin"
            value={origin}
            coords={originCoords}
            onChange={(val) => {
              setOrigin(val);
              setOriginCoords({ lat: null, lng: null });
            }}
            onSelectPlace={(place) => {
              setOrigin(place.name);
              setOriginCoords({ lat: place.lat, lng: place.lng });
            }}
            placeholder="e.g., Chandigarh, Kumbhalgarh..."
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="create-destination" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            Final destination
          </label>
          <PlaceAutocompleteInput
            id="create-destination"
            value={destination}
            coords={destCoords}
            onChange={(val) => {
              setDestination(val);
              setDestCoords({ lat: null, lng: null });
            }}
            onSelectPlace={(place) => {
              setDestination(place.name);
              setDestCoords({ lat: place.lat, lng: place.lng });
            }}
            placeholder="e.g., Tirthan Valley, Varkala..."
            className={inputCls}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="create-start-date" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            Start date
          </label>
          <input
            id="create-start-date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={`${inputCls} tabular-nums`}
          />
        </div>
        <div>
          <label htmlFor="create-end-date" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            End date
          </label>
          <input
            id="create-end-date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={`${inputCls} tabular-nums`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="create-admin-name" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            Your name (Trip Admin)
          </label>
          <input
            id="create-admin-name"
            type="text"
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            placeholder="e.g., Aman"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="create-currency" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            Base currency
          </label>
          <select
            id="create-currency"
            value={baseCurrency}
            onChange={(e) => setBaseCurrency(e.target.value as CurrencyCode)}
            className={inputCls}
          >
            {CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
      >
        {submitting
          ? 'Creating trip...'
          : visibility === 'private'
            ? 'Create private trip'
            : visibility === 'guest'
              ? 'Create quick guest trip'
              : 'Create collaborative trip'}
        <ArrowRight className="w-4 h-4" />
      </button>
    </form>
  );
}
