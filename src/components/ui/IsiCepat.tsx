import React from 'react';

interface TombolIsiCepatProps {
  /** Isi kolom sama dengan isi tombol ini. */
  aktif: boolean;
  /** Pilihan yang paling mungkin dipakai, mis. "Lunasi Rp 240.000". */
  utama?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

/** Tombol isi cepat di bawah kolom angka. Mengetuknya MENGGANTI isi kolom, jadi aman bila terketuk dua kali. */
export function TombolIsiCepat({ aktif, utama = false, disabled, onClick, children }: TombolIsiCepatProps) {
  return (
    <button
      type="button"
      aria-pressed={aktif}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-10 px-3 rounded-lg border text-sm font-semibold tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 disabled:opacity-50 ${
        aktif
          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
          : utama
            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
            : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'
      }`}
    >
      {children}
    </button>
  );
}

export function GrupIsiCepat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-2 mt-2.5" role="group" aria-label={`Isi cepat: ${label}`}>
      {children}
    </div>
  );
}
