import type React from 'react';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { getTripOrPreviewByJoinCode, parseJoinInput } from '../../lib/api/tripService';

interface JoinTripFormProps {
  onJoined: (joinCode: string, inviteToken?: string | null) => void;
}

export function JoinTripForm({ onJoined }: JoinTripFormProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const { joinCode, inviteToken } = parseJoinInput(input);
    if (!joinCode) {
      setError('Enter a trip join code (like RAJ-DEMO) or paste a full invite link.');
      return;
    }

    setLoading(true);
    try {
      const result = await getTripOrPreviewByJoinCode(joinCode, inviteToken);
      if (result.kind === 'preview') {
        onJoined(result.preview.trip.joinCode, result.preview.inviteToken);
      } else {
        onJoined(result.bundle.trip.joinCode, inviteToken);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No trip found with that join code or invite link.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="join-trip-code" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
          Invite link or join code
        </label>
        <input
          id="join-trip-code"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="RAJ-DEMO or https://.../trip/TRP-4821?invite=..."
          className="w-full px-3.5 py-2.5 text-sm font-mono-num bg-white dark:bg-black text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 border border-slate-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 dark:focus:border-indigo-400"
        />
        <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1.5">
          Accepts a private revocable invite URL or a guest join code. Your join timestamp is recorded automatically so earlier expenses are excluded.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-neutral-100 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
      >
        {loading ? 'Looking up trip...' : 'Open trip workspace'}
        <ArrowRight className="w-4 h-4" />
      </button>
    </form>
  );
}
