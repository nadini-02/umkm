import { getWibDate } from '../utils/date';

/**
 * Generator nomor batch otomatis dengan format: BATCH-YYYYMMDD-XXX
 * Contoh: BATCH-20261119-001
 * 
 * @param tglProduksi Tanggal produksi (format YYYY-MM-DD)
 * @param sequence Nomor urut batch pada tanggal tersebut (1, 2, dst)
 */
export function generateBatchId(tglProduksi?: string, sequence: number = 1): string {
  const d = tglProduksi ? getWibDate(tglProduksi) : getWibDate();
  const dateStr = d.format('YYYYMMDD');
  const seqStr = String(sequence).padStart(3, '0');
  return `BATCH-${dateStr}-${seqStr}`;
}
