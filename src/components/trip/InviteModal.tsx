import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { Modal } from '../ui/Modal';
import type { Trip } from '../../types/trip';

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
  trip: Trip;
}

export function InviteModal({ open, onClose, trip }: InviteModalProps) {
  const [copiedField, setCopiedField] = useState<'url' | 'code' | null>(null);
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/trip/${trip.joinCode}`
      : `/trip/${trip.joinCode}`;

  const copyText = async (text: string, field: 'url' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // fallback ignored
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Invite friends to this trip"
      subtitle="Anyone with the link or code can join anytime. Their join timestamp is recorded automatically."
    >
      <div className="space-y-5">
        <div>
          <p className="text-xs font-medium text-slate-600 dark:text-neutral-400 mb-1.5">Trip join code</p>
          <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 dark:bg-neutral-900/70 border border-slate-200 dark:border-neutral-700 rounded-xl">
            <span className="text-xl font-bold font-mono-num tracking-wider text-slate-900 dark:text-neutral-100">
              {trip.joinCode}
            </span>
            <button
              type="button"
              onClick={() => copyText(trip.joinCode, 'code')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-600 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap"
            >
              {copiedField === 'code' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy code
                </>
              )}
            </button>
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-600 dark:text-neutral-400 mb-1.5">Shareable invite link</p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Shareable invite link"
              className="flex-1 min-w-0 px-3 py-2.5 text-xs font-mono-num bg-slate-50 dark:bg-black border border-slate-200 dark:border-neutral-700 rounded-lg text-slate-700 dark:text-neutral-200"
            />
            <button
              type="button"
              onClick={() => copyText(shareUrl, 'url')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedField === 'url' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied link
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy link
                </>
              )}
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-neutral-800 text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
          Late-joiner protection: friends who join mid-trip will not be charged for expenses dated prior to their join time unless a Trip Admin explicitly enables an override.
        </div>
      </div>
    </Modal>
  );
}
