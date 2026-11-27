'use client';

import React, { useEffect, useRef, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { getKejadianList, getMitraList, getSaldoStokList } from '@/lib/services/storageService';
import { executeKoreksi } from '@/lib/services/transactionEngine';
import { efekPembalik, periksaPembatalan, petaPembatalan, type Efek } from '@/lib/services/koreksi';
import type { EventType, Kejadian, Mitra, SaldoStok } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button, buttonClass } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  BarisRincian,
  KontenDimuat,
  PanelPeriksa,
  PanelSelesai,
  Rincian,
  fokusIsianBermasalah,
  pesanGagalMuat,
} from '@/components/ui/AlurTransaksi';
import { hrefKoreksi, hrefRiwayatCatatan } from '@/components/ui/StatusKoreksi';
import { FITUR, LABEL_KEJADIAN, type Fitur } from '@/lib/istilah';

type Step = 'isi' | 'periksa' | 'selesai';

/** Alur tempat mencatat ulang setelah pembatalan, per jenis catatan. */
const FITUR_ASAL: Record<Exclude<EventType, 'koreksi'>, Fitur> = {
  produksi: FITUR.batch,
  titip: FITUR.titip,
  hitung_ulang: FITUR.hitungUlang,
  tarik_ganti: FITUR.tarikGanti,
  pembayaran: FITUR.pembayaran,
  pengeluaran: FITUR.pengeluaran,
};

const hrefCatatUlang = (k: Kejadian) => {
  if (k.jenis === 'koreksi') return FITUR.riwayat.href;
  const f = FITUR_ASAL[k.jenis];
  return k.tokoId && k.jenis !== 'produksi' && k.jenis !== 'pengeluaran' ? `${f.href}?tokoId=${k.tokoId}` : f.href;
};

const bks = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)} bks`;
const rupiahBertanda = (n: number) => `${n > 0 ? '+' : '−'}${formatRupiah(Math.abs(n))}`;
const namaBersih = (nama: string) => nama.replace(/^(Tarik|Ganti): /, '');

function Kepala() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">Batalkan catatan</h1>
      <p className="text-sm text-gray-600 mt-1">
        Catatan yang salah tidak dihapus. Pembatalan disimpan sebagai catatan Koreksi yang membalik stok dan
        tagihannya, lalu Anda bisa mencatat ulang yang benar.
      </p>
    </div>
  );
}

/** Ringkasan catatan asal: jenis, toko, tanggal, barang, dan uang. */
function RingkasCatatan({ k }: { k: Kejadian }) {
  return (
    <Rincian>
      <BarisRincian label="Jenis">{LABEL_KEJADIAN[k.jenis]}</BarisRincian>
      {k.namaTokoSnapshot && <BarisRincian label="Toko">{k.namaTokoSnapshot}</BarisRincian>}
      <BarisRincian label="Tanggal">{formatDateIndo(k.tanggalWib, 'dddd, D MMM YYYY')}</BarisRincian>
      {k.baris.map((b, i) => (
        <BarisRincian key={i} label={namaBersih(b.namaItem)}>
          {b.qty} bks{b.hargaSnapshot > 0 ? ` × ${formatRupiah(b.hargaSnapshot)}` : ''}
        </BarisRincian>
      ))}
      {k.jenis === 'pengeluaran' && (
        <BarisRincian label={k.kategoriPengeluaran || 'Pengeluaran'}>{formatRupiah(k.nominalUang)}</BarisRincian>
      )}
      {k.jenis !== 'pengeluaran' && k.nominalUang > 0 && (
        <BarisRincian label="Uang diterima">{formatRupiah(k.nominalUang)}</BarisRincian>
      )}
      {k.catatan && (
        <BarisRincian label="Catatan" nilaiClassName="text-gray-900">
          {k.catatan}
        </BarisRincian>
      )}
    </Rincian>
  );
}

/** Apa yang berubah bila catatan ini dibatalkan, dalam kata-kata owner. */
function DampakPembatalan({ k, efek, namaLokasi }: { k: Kejadian; efek: Efek; namaLokasi: (id: string) => string }) {
  const baris: { label: string; nilai: string }[] = [];
  for (const s of efek.stok.values()) {
    baris.push({ label: `Stok ${s.namaItem} di ${namaLokasi(s.lokasiId)}`, nilai: bks(s.delta) });
  }
  if (efek.tagihan) {
    const t = efek.tagihan;
    const ubahTagihan = t.seharusnya - t.diterima;
    if (t.seharusnya !== 0 && t.diterima !== 0) {
      baris.push({ label: 'Nilai barang ditagih', nilai: rupiahBertanda(t.seharusnya) });
      baris.push({ label: 'Uang diterima tercatat', nilai: rupiahBertanda(t.diterima) });
    }
    if (ubahTagihan !== 0) {
      baris.push({ label: `Tagihan ${t.namaToko}`, nilai: rupiahBertanda(ubahTagihan) });
    }
  }
  if (k.jenis === 'pengeluaran') {
    baris.push({ label: 'Pengeluaran di laporan', nilai: rupiahBertanda(-k.nominalUang) });
  }

  if (baris.length === 0) {
    return <p className="text-sm text-gray-700">Tidak ada stok atau tagihan yang berubah.</p>;
  }
  const uangIkutBatal = k.jenis !== 'pengeluaran' && k.nominalUang > 0;
  return (
    <div className="space-y-2">
    {uangIkutBatal && (
      <p className="text-sm text-amber-950 bg-amber-50 border border-amber-200 rounded-xl p-3">
        Uang {formatRupiah(k.nominalUang)} yang sudah Anda terima ikut keluar dari catatan. Bila uangnya memang
        diterima, catat lagi saat mencatat ulang.
      </p>
    )}
    <Rincian kotak>
      {baris.map((b) => (
        <BarisRincian key={b.label} label={b.label}>
          <span className="whitespace-nowrap">{b.nilai}</span>
        </BarisRincian>
      ))}
    </Rincian>
    </div>
  );
}

function KoreksiForm() {
  const searchParams = useSearchParams();
  const kejadianId = searchParams?.get('id') || '';

  const [semua, setSemua] = useState<Kejadian[]>([]);
  const [saldoStok, setSaldoStok] = useState<SaldoStok[]>([]);
  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [dimuat, setDimuat] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [alasan, setAlasan] = useState('');
  const [step, setStep] = useState<Step>('isi');
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [dibatalkan, setDibatalkan] = useState<Kejadian | null>(null);

  const formRef = useRef<HTMLFormElement>(null);

  const ambilData = async (): Promise<() => void> => {
    try {
      const [k, s, m] = await Promise.all([getKejadianList(), getSaldoStokList(), getMitraList()]);
      return () => {
        setSemua(k);
        setSaldoStok(s);
        setMitraList(m);
        setDimuat(true);
        setLoadError(null);
      };
    } catch (e) {
      console.error(e);
      return () => setLoadError(pesanGagalMuat('Data catatan'));
    }
  };

  const loadData = async () => {
    setLoadError(null);
    (await ambilData())();
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const terapkan = await ambilData();
      if (active) terapkan();
    })();
    return () => {
      active = false;
    };
    // Muat ulang saat owner berpindah ke catatan lain (mis. dari daftar penghalang).
  }, [kejadianId]);

  // Pindah ke catatan lain: mulai dari awal.
  const [idTerakhir, setIdTerakhir] = useState(kejadianId);
  if (idTerakhir !== kejadianId) {
    setIdTerakhir(kejadianId);
    setStep('isi');
    setAlasan('');
    setShowErrors(false);
    setSubmitError(null);
    setDibatalkan(null);
  }

  const asal = semua.find((k) => k.id === kejadianId);
  const namaLokasi = (id: string) =>
    id === 'gudang'
      ? 'gudang'
      : mitraList.find((m) => m.id === id)?.namaToko || (asal?.tokoId === id ? asal.namaTokoSnapshot : '') || 'toko';
  const labelCatatan = (k: Kejadian) => [LABEL_KEJADIAN[k.jenis], k.namaTokoSnapshot].filter(Boolean).join(' · ');

  const errorAlasan = !alasan.trim() ? 'Tulis alasan singkat, mis. "salah ketik jumlah".' : undefined;
  const err = showErrors ? errorAlasan : undefined;

  const handlePeriksa = (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setSubmitError(null);
    if (!errorAlasan) setStep('periksa');
    else fokusIsianBermasalah(formRef.current);
  };

  const handleSimpan = async () => {
    if (!asal || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await executeKoreksi({ kejadian: asal, alasan });
      setDibatalkan(asal);
      setStep('selesai');
      await loadData();
    } catch (e: unknown) {
      const pesan = e instanceof Error ? e.message : '';
      setSubmitError(
        pesan
          ? `Belum tersimpan: ${pesan}`
          : 'Belum tersimpan karena koneksi bermasalah. Isian Anda masih utuh, coba simpan lagi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- Render ----------
  const isi = () => {
    if (step === 'selesai' && dibatalkan) {
      const f = dibatalkan.jenis === 'koreksi' ? null : FITUR_ASAL[dibatalkan.jenis];
      return (
        <PanelSelesai
          judul={`${labelCatatan(dibatalkan)} dibatalkan`}
          keterangan={`Catatan tanggal ${formatDateIndo(dibatalkan.tanggalWib)} tidak lagi dihitung. Stok dan tagihan sudah dikembalikan.`}
          aksi={
            <>
              {f && (
                <Link href={hrefCatatUlang(dibatalkan)} className={buttonClass({ variant: 'primary', size: 'lg' })}>
                  Catat ulang di {f.nama}
                </Link>
              )}
              <Link
                href={hrefRiwayatCatatan(dibatalkan.id)}
                className={buttonClass({ variant: 'outline', size: 'lg' })}
              >
                Lihat di {FITUR.riwayat.nama}
              </Link>
              <Link href={FITUR.beranda.href} className={buttonClass({ variant: 'ghost', size: 'lg' })}>
                Selesai, ke beranda
              </Link>
            </>
          }
        />
      );
    }

    if (!asal) {
      return (
        <Card className="space-y-2 text-center">
          <p className="text-base font-semibold text-gray-800">Catatan tidak ditemukan</p>
          <p className="text-sm text-gray-600">Buka catatan yang ingin dibatalkan dari {FITUR.riwayat.nama}.</p>
          <Link
            href={FITUR.riwayat.href}
            className="inline-block text-sm font-semibold text-emerald-700 underline underline-offset-2"
          >
            Buka {FITUR.riwayat.nama}
          </Link>
        </Card>
      );
    }

    const hasil = periksaPembatalan(asal, semua, saldoStok);
    const pembatalan = petaPembatalan(semua).get(asal.id);

    const kartuCatatan = (
      <Card className="space-y-3">
        <h2 className="text-base font-bold text-gray-900">Catatan yang akan dibatalkan</h2>
        <RingkasCatatan k={asal} />
      </Card>
    );

    if (!hasil.bisa && hasil.alasan === 'koreksi') {
      return (
        <>
          {kartuCatatan}
          <Card className="space-y-2">
            <p className="text-sm text-gray-800">
              Ini catatan Koreksi, jadi tidak bisa dibatalkan. Bila pembatalannya keliru, catat ulang transaksi
              aslinya lewat alurnya.
            </p>
            {asal.koreksiKejadianId && (
              <Link
                href={hrefRiwayatCatatan(asal.koreksiKejadianId)}
                className="inline-block text-sm font-semibold text-emerald-700 underline underline-offset-2"
              >
                Lihat catatan yang dibatalkan
              </Link>
            )}
          </Card>
        </>
      );
    }

    if (!hasil.bisa && hasil.alasan === 'sudah_dibatalkan') {
      return (
        <>
          {kartuCatatan}
          <Card className="space-y-1">
            <p className="text-sm font-bold text-gray-900">Catatan ini sudah dibatalkan</p>
            {pembatalan && (
              <p className="text-sm text-gray-700">
                Pada {formatDateIndo(new Date(pembatalan.timestamp))}
                {pembatalan.catatan ? ` · Alasan: ${pembatalan.catatan}` : ''}
              </p>
            )}
          </Card>
        </>
      );
    }

    if (!hasil.bisa && hasil.alasan === 'stok_bergerak') {
      return (
        <>
          {kartuCatatan}
          <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3 text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertTriangle aria-hidden="true" className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
              <div className="space-y-1">
                <h2 className="text-base font-bold">Belum bisa dibatalkan</h2>
                {hasil.kekurangan.map((x) => (
                  <p key={x.saldoId} className="text-sm">
                    Stok {x.namaItem} di {namaLokasi(x.lokasiId)} tinggal <strong>{x.ada} bks</strong>, sedangkan
                    pembatalan perlu mengurangi <strong>{x.perlu} bks</strong>.
                  </p>
                ))}
              </div>
            </div>

            {hasil.penghalang.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm">
                  Barang ini sudah dipakai catatan sesudahnya. Batalkan dulu catatan berikut, mulai dari yang paling
                  atas, lalu kembali ke sini:
                </p>
                <ol className="space-y-2">
                  {hasil.penghalang.map((p, i) => (
                    <li key={p.id}>
                      <Link
                        href={hrefKoreksi(p.id)}
                        className="flex items-center justify-between gap-3 min-h-12 rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        <span>
                          <span className="font-semibold text-gray-900">
                            {i + 1}. {labelCatatan(p)}
                          </span>
                          <span className="block text-gray-700">{formatDateIndo(p.tanggalWib)}</span>
                        </span>
                        <ArrowRight aria-hidden="true" className="w-4 h-4 shrink-0 text-amber-800" />
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p className="text-sm">
                Periksa {FITUR.riwayat.nama} barang ini untuk melihat ke mana stoknya berpindah.
              </p>
            )}
          </div>
        </>
      );
    }

    const efek = efekPembalik(asal);

    if (step === 'periksa') {
      return (
        <PanelPeriksa
          peringatan="Pembatalan tidak bisa diurungkan. Catatan asal tetap tersimpan dengan tanda Dibatalkan."
          error={submitError}
          onUbah={() => setStep('isi')}
          onSimpan={handleSimpan}
          menyimpan={submitting}
        >
          <RingkasCatatan k={asal} />
          <div className="space-y-2">
            <p className="text-sm font-semibold text-gray-900">Yang berubah</p>
            <DampakPembatalan k={asal} efek={efek} namaLokasi={namaLokasi} />
          </div>
          <Rincian>
            <BarisRincian label="Alasan" nilaiClassName="text-gray-900">
              {alasan.trim()}
            </BarisRincian>
          </Rincian>
        </PanelPeriksa>
      );
    }

    return (
      <>
        {kartuCatatan}
        <form ref={formRef} onSubmit={handlePeriksa} noValidate className="space-y-5">
          <Card className="space-y-4">
            <div className="space-y-2">
              <h2 className="text-base font-bold text-gray-900">Yang berubah bila dibatalkan</h2>
              <DampakPembatalan k={asal} efek={efek} namaLokasi={namaLokasi} />
            </div>
            <Input
              id="koreksi-alasan"
              label="Alasan pembatalan"
              placeholder="Contoh: salah ketik jumlah"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              maxLength={200}
              error={err}
              helper="Tercatat di riwayat, agar jelas kenapa catatan ini dibatalkan."
            />
          </Card>
          <Button type="submit" size="lg" className="w-full gap-2">
            Periksa sebelum simpan
            <ArrowRight aria-hidden="true" className="w-5 h-5" />
          </Button>
        </form>
      </>
    );
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <Kepala />
      <KontenDimuat dimuat={dimuat} error={loadError} teksMemuat="Memuat catatan…" onCobaLagi={loadData}>
        {isi()}
      </KontenDimuat>
    </div>
  );
}

export default function KoreksiPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-xl mx-auto space-y-6">
          <Kepala />
          <p role="status" className="py-12 text-center text-sm text-gray-600">
            Memuat catatan…
          </p>
        </div>
      }
    >
      <KoreksiForm />
    </Suspense>
  );
}
