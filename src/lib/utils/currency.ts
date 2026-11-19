/**
 * Utilitas format mata uang Rupiah sesuai PRD Bagian 9:
 * Bahasa Indonesia, mata uang Rupiah bulat tanpa desimal.
 */

export function formatRupiah(amount: number): string {
  if (isNaN(amount) || amount === null || amount === undefined) {
    return 'Rp 0';
  }
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(Math.round(amount));

  return `Rp ${formatted}`;
}

export function parseRupiah(value: string | number): number {
  if (typeof value === 'number') return Math.round(value);
  if (!value) return 0;
  // Hapus semua karakter non-angka kecuali tanda minus
  const cleaned = value.replace(/[^0-9-]/g, '');
  const parsed = parseInt(cleaned, 10);
  return isNaN(parsed) ? 0 : parsed;
}
