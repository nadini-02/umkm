'use client';

import React from 'react';

export interface OpsiKartu<T extends string> {
  nilai: T;
  judul: string;
  keterangan?: string;
  ikon?: React.ReactNode;
  /** Warna saat terpilih. rose untuk pilihan yang membuang barang. */
  nada?: 'emerald' | 'rose';
}

interface PilihanKartuProps<T extends string> {
  name: string;
  legend: string;
  /** Sembunyikan legend dari layar bila judul bagian di atasnya sudah menjelaskan pilihan ini. */
  legendTersembunyi?: boolean;
  opsi: OpsiKartu<T>[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string;
  /** Kartu pendek tanpa keterangan, mis. metode bayar. */
  padat?: boolean;
  /** Catatan di bawah pilihan, mis. nilai barang dibuang. */
  children?: React.ReactNode;
}

/**
 * Pilihan berbentuk kartu di atas radio asli: panah kiri/kanan berpindah pilihan, Tab masuk sekali,
 * dan pembaca layar menyebut nama kelompoknya. Tidak ada pilihan bawaan bila value null.
 */
export function PilihanKartu<T extends string>({
  name,
  legend,
  legendTersembunyi = false,
  opsi,
  value,
  onChange,
  error,
  padat = false,
  children,
}: PilihanKartuProps<T>) {
  const errorId = error ? `${name}-error` : undefined;

  return (
    <fieldset>
      <legend
        className={
          legendTersembunyi ? 'sr-only' : 'block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5'
        }
      >
        {legend}
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {opsi.map((o) => {
          const dipilih = value === o.nilai;
          const rose = o.nada === 'rose';
          return (
            <label
              key={o.nilai}
              className={`relative flex items-center gap-2 rounded-xl border text-left cursor-pointer select-none transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-offset-1 ${
                padat ? 'min-h-11 px-3 py-2' : 'min-h-14 p-3'
              } ${
                dipilih
                  ? rose
                    ? 'border-rose-600 bg-rose-50 text-rose-900 ring-2 ring-rose-200 has-[:focus-visible]:ring-rose-500'
                    : 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-200 has-[:focus-visible]:ring-emerald-500'
                  : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50 has-[:focus-visible]:ring-emerald-500'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.nilai}
                checked={dipilih}
                onChange={() => onChange(o.nilai)}
                // aria-invalid tidak berlaku untuk radio; pesan error dibacakan lewat describedby,
                // dan data-galat membuat "Periksa" yang gagal memindahkan fokus ke sini.
                aria-describedby={errorId}
                data-galat={error ? true : undefined}
                className="sr-only"
              />
              {o.ikon}
              <span className="min-w-0">
                <span className="block text-sm font-bold">{o.judul}</span>
                {o.keterangan && <span className="block text-xs text-gray-600">{o.keterangan}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-600 font-medium">
          {error}
        </p>
      )}
      {children}
    </fieldset>
  );
}
