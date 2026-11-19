import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import 'dayjs/locale/id.js';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.locale('id');

export const TIMEZONE_WIB = 'Asia/Jakarta';

/**
 * Mendapatkan instance dayjs dalam zona waktu WIB
 */
export function getWibDate(dateInput?: string | number | Date): dayjs.Dayjs {
  if (dateInput) {
    return dayjs(dateInput).tz(TIMEZONE_WIB);
  }
  return dayjs().tz(TIMEZONE_WIB);
}

/**
 * Mengembalikan objek kunci tanggal WIB untuk pengindeksan dokumen kejadian
 * Contoh: { tanggalWib: "2026-11-19", bulanWib: "2026-11", tahunWib: "2026" }
 */
export function getWibKeys(dateInput?: string | number | Date) {
  const d = getWibDate(dateInput);
  return {
    tanggalWib: d.format('YYYY-MM-DD'),
    bulanWib: d.format('YYYY-MM'),
    tahunWib: d.format('YYYY'),
    timestampMs: d.valueOf(),
  };
}

/**
 * Format tanggal dalam format standar Indonesia
 * Contoh: "19 Nov 2026" atau "Kamis, 19 November 2026"
 */
export function formatDateIndo(dateInput: string | number | Date, formatStr: string = 'DD MMM YYYY'): string {
  if (!dateInput) return '-';
  return getWibDate(dateInput).format(formatStr);
}

/**
 * Menghitung selisih hari sampai tanggal kadaluarsa dari hari ini (WIB)
 * Hasil < 0 : sudah kadaluarsa
 * Hasil 0 - 14 : hampir kadaluarsa (< 14 hari)
 * Hasil > 14 : aman
 */
export function getDaysUntilExpiry(tglKadaluarsa: string): number {
  const today = getWibDate().startOf('day');
  const expiry = getWibDate(tglKadaluarsa).startOf('day');
  return expiry.diff(today, 'day');
}

export type ExpiryStatus = 'expired' | 'near_expiry' | 'safe';

export function getExpiryStatus(tglKadaluarsa: string): ExpiryStatus {
  const diffDays = getDaysUntilExpiry(tglKadaluarsa);
  if (diffDays < 0) return 'expired';
  if (diffDays <= 14) return 'near_expiry';
  return 'safe';
}
