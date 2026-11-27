'use client';

import React from 'react';
import { TombolIsiCepat, GrupIsiCepat } from './IsiCepat';

export interface PilihanJumlah {
  nilai: number;
  label: string;
  /** Aksi khusus saat dipilih, mis. "Semua laku" yang juga mengosongkan jumlah ditarik. */
  onPilih?: () => void;
}

interface JumlahInputProps {
  id: string;
  label: string;
  /** Hanya digit. String kosong berarti belum diisi. */
  value: string;
  onChange: (value: string) => void;
  satuan?: 'bks';
  /** masuk: jumlah yang menjadi tagihan (hijau). */
  tone?: 'netral' | 'masuk';
  hint?: string;
  error?: string;
  /** Tandai kolom bermasalah tanpa pesan sendiri, karena pesannya tampil di tempat lain. */
  invalid?: boolean;
  /** id elemen lain yang menjelaskan kolom ini, mis. pesan di ringkasan stok. */
  describedBy?: string;
  pilihan?: PilihanJumlah[];
  maxDigits?: number;
}

const NAMA_SATUAN = { bks: 'bungkus' } as const;

/** Hanya angka bulat ≥ 0. Nol di depan dibuang; kosong tetap kosong agar owner sadar belum mengisi. */
export const bersihkanJumlah = (val: string, maxDigits = 6) =>
  val.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, maxDigits);

/**
 * Kolom jumlah barang, pasangan RupiahInput: keypad angka di HP, satuan tertulis di dalam kolom,
 * tanpa placeholder "0" (kolom kosong harus terlihat kosong), dan tombol isi cepat yang mengganti isi.
 */
export function JumlahInput({
  id,
  label,
  value,
  onChange,
  satuan = 'bks',
  tone = 'netral',
  hint,
  error,
  invalid = false,
  describedBy,
  pilihan,
  maxDigits = 6,
}: JumlahInputProps) {
  const bermasalah = !!error || invalid;
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint && !error ? `${id}-keterangan` : undefined;
  const keterangan = [errorId, hintId, describedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className="w-full">
      <label htmlFor={id} className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
        {label}
        <span className="sr-only"> ({NAMA_SATUAN[satuan]})</span>
      </label>
      <div
        className={`flex items-center rounded-xl border bg-white transition-colors focus-within:ring-2 ${
          bermasalah
            ? 'border-red-400 focus-within:ring-red-200'
            : 'border-gray-300 focus-within:border-emerald-600 focus-within:ring-emerald-200'
        }`}
      >
        <input
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(bersihkanJumlah(e.target.value, maxDigits))}
          aria-invalid={bermasalah ? true : undefined}
          aria-describedby={keterangan}
          className={`w-full min-w-0 bg-transparent pl-3.5 pr-2 py-2.5 text-lg font-bold tabular-nums rounded-xl focus:outline-none ${
            tone === 'masuk' ? 'text-emerald-800' : 'text-gray-900'
          }`}
        />
        <span aria-hidden="true" className="pr-3.5 text-sm font-semibold text-gray-600 select-none">
          {satuan}
        </span>
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-600 font-medium">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="mt-1 text-xs text-gray-600">
          {hint}
        </p>
      )}
      {pilihan && pilihan.length > 0 && (
        <GrupIsiCepat label={label}>
          {pilihan.map((p) => (
            <TombolIsiCepat
              key={p.label}
              aktif={value === String(p.nilai)}
              onClick={() => (p.onPilih ? p.onPilih() : onChange(String(p.nilai)))}
            >
              {p.label}
            </TombolIsiCepat>
          ))}
        </GrupIsiCepat>
      )}
    </div>
  );
}
