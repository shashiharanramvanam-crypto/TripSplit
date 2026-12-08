import type React from 'react';

export const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-white dark:bg-black text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 border border-slate-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 dark:focus:border-indigo-400';

interface FormFieldProps {
  id: string;
  label: string;
  className?: string;
  children: React.ReactNode;
}

export function FormField({ id, label, className, children }: FormFieldProps) {
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
      >
        {label}
      </label>
      {children}
    </div>
  );
}
