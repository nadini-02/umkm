import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helper?: string;
}

export function Input({ label, error, helper, id, className = '', ...props }: InputProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  const errorId = inputId && error ? `${inputId}-error` : undefined;
  const helperId = inputId && helper && !error ? `${inputId}-keterangan` : undefined;
  const describedBy = [props['aria-describedby'], errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
          {label}
        </label>
      )}
      <input
        id={inputId}
        // 16px di HP: kolom di bawah 16px membuat Safari iPhone memperbesar halaman saat kolom disentuh.
        className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-base sm:text-sm transition-colors text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 ${
          error
            ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
            : 'border-gray-300 focus:border-emerald-600 focus:ring-emerald-200'
        } ${className}`}
        {...props}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={describedBy}
      />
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
