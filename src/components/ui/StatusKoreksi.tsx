import Link from 'next/link';
import { Undo2 } from 'lucide-react';
import type { Kejadian } from '@/types';
import { formatDateIndo } from '@/lib/utils/date';
import { LABEL_KEJADIAN } from '@/lib/istilah';

export const hrefKoreksi = (kejadianId: string) => `/koreksi?id=${encodeURIComponent(kejadianId)}`;
export const hrefRiwayatCatatan = (kejadianId: string) => `/riwayat?id=${encodeURIComponent(kejadianId)}`;

const tautan =
  'font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded';

/**
 * Baris status koreksi di bawah sebuah catatan (Riwayat, Detail Toko):
 * - catatan koreksi: menyebut catatan yang dibatalkannya;
 * - catatan yang sudah dibatalkan: kapan, alasannya, dan tautan ke koreksinya;
 * - catatan biasa: tautan "Batalkan catatan ini".
 */
export function StatusKoreksi({ kejadian, pembatalan }: { kejadian: Kejadian; pembatalan?: Kejadian }) {
  if (kejadian.jenis === 'koreksi') {
    return (
      <p className="text-sm text-gray-700">
        Membatalkan {kejadian.jenisDikoreksi ? LABEL_KEJADIAN[kejadian.jenisDikoreksi] : 'catatan'} tanggal{' '}
        {formatDateIndo(kejadian.tanggalWib)}.{' '}
        {kejadian.koreksiKejadianId && (
          <Link href={hrefRiwayatCatatan(kejadian.koreksiKejadianId)} className={tautan}>
            Lihat catatan asal
          </Link>
        )}
      </p>
    );
  }

  if (pembatalan) {
    return (
      <div className="text-sm text-gray-800 bg-gray-100 border border-gray-300 rounded-xl px-3 py-2">
        <p>
          <span className="font-bold">Dibatalkan</span> pada {formatDateIndo(new Date(pembatalan.timestamp))}
          {pembatalan.catatan ? ` · Alasan: ${pembatalan.catatan}` : ''}
        </p>
        <p className="text-gray-600">Catatan ini tidak lagi dihitung di stok, tagihan, dan laporan.</p>
      </div>
    );
  }

  return (
    <Link
      href={hrefKoreksi(kejadian.id)}
      className="inline-flex items-center gap-1.5 min-h-10 px-2 -mx-2 rounded-lg text-sm font-semibold text-gray-600 hover:text-gray-900 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
    >
      <Undo2 aria-hidden="true" className="w-4 h-4" />
      Batalkan catatan ini
    </Link>
  );
}
