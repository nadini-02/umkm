import React from 'react';

interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'className'> {
  id: string;
  label: string;
  error?: string;
  helper?: string;
  /** id elemen lain yang menjelaskan pilihan ini, mis. ringkasan stok batch terpilih. */
  describedBy?: string;
}

/** Daftar pilihan dengan label, petunjuk, dan pesan error yang terhubung untuk pembaca layar. */
export function Select({ id, label, error, helper, describedBy, children, ...props }: SelectProps) {
  const errorId = error ? `${id}-error` : undefined;
  const helperId = helper && !error ? `${id}-keterangan` : undefined;
  const keterangan = [errorId, helperId, describedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className="w-full">
      <label htmlFor={id} className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
        {label}
      </label>
      <select
        id={id}
        className={`w-full px-3.5 py-3 bg-white border rounded-xl text-base font-medium text-gray-900 transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
            : 'border-gray-300 focus:border-emerald-600 focus:ring-emerald-200'
        }`}
        {...props}
        aria-invalid={error ? true : undefined}
        aria-describedby={keterangan}
      >
        {children}
      </select>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-600 font-medium">
          {error}
        </p>
      )}
      {helper && !error && (
        <p id={helperId} className="mt-1 text-xs text-gray-600">
          {helper}
        </p>
      )}
    </div>
  );
}
