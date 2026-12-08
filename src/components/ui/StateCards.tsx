import { AlertCircle, RefreshCw } from 'lucide-react';

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  const rowKeys = Array.from({ length: rows }, (_, idx) => `skeleton-row-${idx + 1}`);
  return (
    <div
      role="status"
      className="space-y-4 animate-pulse"
      aria-busy="true"
      aria-label="Loading content"
    >
      <div className="h-8 w-56 bg-slate-200 dark:bg-neutral-900 rounded-lg" />
      <div className="h-4 w-80 max-w-full bg-slate-100 dark:bg-neutral-900/70 rounded" />
      <div className="space-y-3 pt-2">
        {rowKeys.map((rowKey) => (
          <div
            key={rowKey}
            className="h-20 bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-4 flex items-center justify-between"
          >
            <div className="space-y-2 flex-1">
              <div className="h-4 w-44 bg-slate-200 dark:bg-neutral-900 rounded" />
              <div className="h-3 w-64 max-w-[75%] bg-slate-100 dark:bg-neutral-900/70 rounded" />
            </div>
            <div className="h-6 w-20 bg-slate-100 dark:bg-neutral-900/70 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl px-6 py-12 text-center">
      <h3 className="text-base font-semibold text-slate-900 dark:text-neutral-100">{title}</h3>
      <p className="text-sm text-slate-500 dark:text-neutral-400 mt-1.5 max-w-md mx-auto leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorBanner({
  title = 'Something went wrong',
  message,
  onRetry,
  actionLabel,
  onAction,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-200">{title}</h3>
          <p className="text-sm text-rose-700 dark:text-rose-300 mt-0.5">{message}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-800 dark:text-rose-200 bg-white dark:bg-neutral-950 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-950 rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        )}
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="px-3.5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors whitespace-nowrap"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
