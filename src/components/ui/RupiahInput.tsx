'use client';

import React, { useLayoutEffect, useRef } from 'react';
import {
  formatRupiah,
  formatAngkaRupiah,
  terbilangRupiah,
  bacaKetikanRupiah,
  bacaTempelRupiah,
  hapusMelewatiPemisah,
  posisiSetelahDigit,
  HasilKetikRupiah,
} from '@/lib/utils/currency';
import { TombolIsiCepat, GrupIsiCepat } from './IsiCepat';

export interface RupiahPreset {
  value: number;
  /** Teks tombol. Bawaan: nominalnya, mis. "Rp 50.000". */
  label?: string;
  /** Tombol yang paling mungkin dipakai, mis. "Lunasi Rp 240.000". */
  utama?: boolean;
}

interface RupiahInputProps {
  id: string;
  label: string;
  /** null berarti belum diisi; 0 berarti benar-benar nol. */
  value: number | null;
  onChange: (value: number | null) => void;
  /** lg untuk nominal utama formulir, md untuk kolom di dalam baris. */
  size?: 'md' | 'lg';
  /** Warna angka: masuk (uang diterima), keluar (uang dikeluarkan), netral (harga). */
  tone?: 'masuk' | 'keluar' | 'netral';
  /** Eja nominal dengan kata di bawah kolom, untuk menangkap kelebihan atau kekurangan satu nol. */
  terbilang?: boolean;
  /** Petunjuk yang tampil saat kolom kosong, atau selalu bila terbilang dimatikan. */
  hint?: string;
  error?: string;
  /** Tombol isi cepat. Mengetuk tombol MENGGANTI isi kolom (tidak menambah), jadi aman bila terketuk dua kali. */
  presets?: RupiahPreset[];
  maxDigits?: number;
  /** Bawaan kosong: placeholder "0" terbaca seperti nilai nol sungguhan, padahal kolom belum diisi. */
  placeholder?: string;
  disabled?: boolean;
}

/**
 * Kolom nominal Rupiah untuk seluruh aplikasi: titik ribuan muncul sendiri saat mengetik
 * ("1.500.000"), keypad angka di HP, nominal dieja dengan kata, dan tombol isi cepat
 * yang selalu mengganti isi kolom.
 */
export function RupiahInput({
  id,
  label,
  value,
  onChange,
  size = 'lg',
  tone = 'netral',
  terbilang = true,
  hint,
  error,
  presets,
  maxDigits = 12,
  placeholder = '',
  disabled = false,
}: RupiahInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const kursorDigit = useRef<number | null>(null);

  // Setelah angka diformat ulang, kembalikan kursor ke posisi digit yang sama.
  useLayoutEffect(() => {
    const el = inputRef.current;
    const target = kursorDigit.current;
    kursorDigit.current = null;
    if (!el || target === null || document.activeElement !== el) return;
    const pos = posisiSetelahDigit(el.value, target);
    el.setSelectionRange(pos, pos);
  });

  const terapkan = (hasil: HasilKetikRupiah, el: HTMLInputElement) => {
    if (hasil.nilai === value) {
      // Nilai tidak berubah (mis. huruf atau tanda baca diketik): React tidak menggambar ulang,
      // jadi rapikan isi kolom dan kursornya di sini agar kursor tidak melompat ke ujung.
      const tampil = hasil.nilai === null ? '' : formatAngkaRupiah(hasil.nilai);
      el.value = tampil;
      const pos = posisiSetelahDigit(tampil, hasil.kursorDigit);
      el.setSelectionRange(pos, pos);
      return;
    }
    kursorDigit.current = hasil.kursorDigit;
    onChange(hasil.nilai);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    terapkan(bacaKetikanRupiah(el.value, el.selectionStart ?? el.value.length, maxDigits), el);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Backspace' && e.key !== 'Delete') return;
    const el = e.currentTarget;
    const awal = el.selectionStart ?? 0;
    if (awal !== (el.selectionEnd ?? awal)) return;
    const hasil = hapusMelewatiPemisah(el.value, awal, e.key === 'Backspace' ? 'kiri' : 'kanan');
    if (!hasil) return;
    e.preventDefault();
    terapkan(bacaKetikanRupiah(hasil.mentah, hasil.posisi, maxDigits), el);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const teks = e.clipboardData.getData('text');
    if (!teks) return;
    e.preventDefault();
    const el = e.currentTarget;
    const awal = el.selectionStart ?? el.value.length;
    terapkan(bacaTempelRupiah(teks, el.value, awal, el.selectionEnd ?? awal, maxDigits), el);
  };

  const besar = size === 'lg';
  const warnaAngka = { masuk: 'text-emerald-800', keluar: 'text-rose-700', netral: 'text-gray-900' }[tone];
  const keterangan = terbilang && value !== null && value > 0 ? terbilangRupiah(value) : hint;
  const describedBy =
    [keterangan ? `${id}-keterangan` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;

  return (
    <div className="w-full">
      <label htmlFor={id} className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
        {label}
      </label>
      <div
        className={`flex items-center rounded-xl border bg-white transition-colors focus-within:ring-2 ${
          error
            ? 'border-red-400 focus-within:ring-red-200'
            : 'border-gray-300 focus-within:border-emerald-600 focus-within:ring-emerald-200'
        } ${disabled ? 'opacity-60' : ''}`}
      >
        <span
          aria-hidden="true"
          className={`pl-3.5 font-bold text-gray-600 select-none ${besar ? 'text-xl' : 'text-sm'}`}
        >
          Rp
        </span>
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={value === null ? '' : formatAngkaRupiah(value)}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`w-full min-w-0 bg-transparent px-2 font-bold tabular-nums placeholder:text-gray-500 focus:outline-none rounded-xl ${
            besar ? 'py-3 text-2xl' : 'py-2.5 text-base'
          } ${warnaAngka}`}
        />
      </div>

      {keterangan && (
        <p
          id={`${id}-keterangan`}
          className={`mt-1.5 text-gray-700 first-letter:uppercase ${besar ? 'text-sm' : 'text-xs'}`}
        >
          {keterangan}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600 font-medium">
          {error}
        </p>
      )}

      {presets && presets.length > 0 && (
        <GrupIsiCepat label={label}>
          {presets.map((p) => (
            <TombolIsiCepat
              key={`${p.value}-${p.label ?? ''}`}
              aktif={value === p.value}
              utama={p.utama}
              disabled={disabled}
              onClick={() => onChange(p.value)}
            >
              {p.label ?? formatRupiah(p.value)}
            </TombolIsiCepat>
          ))}
        </GrupIsiCepat>
      )}
    </div>
  );
}
