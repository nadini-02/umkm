'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  getMitraList,
  getSaldoStokList,
  getVarianList,
  getKejadianList,
} from '@/lib/services/storageService';
import { executeTarikGanti } from '@/lib/services/transactionEngine';
import { Mitra, SaldoStok, VarianKemasan, Kejadian } from '@/types';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { formatRupiah } from '@/lib/utils/currency';
import { Card } from '@/components/ui/Card';
import { Button, buttonClass } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { JumlahInput } from '@/components/ui/JumlahInput';
import { PilihanKartu } from '@/components/ui/PilihanKartu';
import {
  BarisRincian,
  GagalMuat,
  KosongToko,
  Memuat,
  OPSI_TUJUAN_TARIKAN,
  PanelPeriksa,
  PanelSelesai,
  Rincian,
  fokusIsianBermasalah,
} from '@/components/ui/AlurTransaksi';
import {
  FITUR,
  TUJUAN_TARIKAN,
  keteranganKadaluarsa,
  urutKadaluarsa,
  type TujuanTarikan,
} from '@/lib/istilah';
import { kejadianEfektif } from '@/lib/services/koreksi';
import { ArrowRight } from 'lucide-react';

type Step = 'isi' | 'periksa' | 'selesai';
type Pengganti = 'kirim' | 'tarik_saja';

const OPSI_PENGGANTI = [
  { nilai: 'kirim' as const, judul: 'Kirim pengganti', keterangan: 'Gratis untuk toko' },
  { nilai: 'tarik_saja' as const, judul: 'Tarik saja', keterangan: 'Tanpa barang pengganti' },
];

const PESAN_MEMUAT = 'Memuat data stok toko dan gudang…';
const PESAN_GAGAL_MUAT = 'Data toko dan stok gagal dimuat. Periksa koneksi internet lalu coba lagi.';

interface HasilSimpan {
  tokoId: string;
  namaToko: string;
  namaLama: string;
  tarik: number;
  tujuan: TujuanTarikan;
  namaBaru: string;
  ganti: number;
  sisaBatchDiToko: number;
}

function Kepala() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">{FITUR.tarikGanti.nama}</h1>
      <p className="text-sm text-gray-600 mt-1">
        Tarik barang kadaluarsa atau rusak dari toko, lalu kirim pengganti dari gudang bila perlu. Tagihan toko tidak
        berubah.
      </p>
    </div>
  );
}

function TarikGantiForm() {
  const searchParams = useSearchParams();
  const urlTokoId = searchParams?.get('tokoId') || '';
  const urlBatchLamaId = searchParams?.get('batchLamaId') || searchParams?.get('batchId') || '';

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [allSaldoStok, setAllSaldoStok] = useState<SaldoStok[]>([]);
  const [varianList, setVarianList] = useState<VarianKemasan[]>([]);
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Tidak ada pilihan otomatis untuk toko, jumlah, maupun tujuan barang tarikan.
  const [tokoId, setTokoId] = useState('');
  const [batchLamaId, setBatchLamaId] = useState('');
  const [qtyTarik, setQtyTarik] = useState('');
  const [statusSisa, setStatusSisa] = useState<TujuanTarikan | null>(null);
  const [kirimGanti, setKirimGanti] = useState(true);
  const [batchBaruId, setBatchBaruId] = useState('');
  const [qtyGanti, setQtyGanti] = useState('');
  const [gantiDiubah, setGantiDiubah] = useState(false);
  const todayWib = getWibDate().format('YYYY-MM-DD');
  const [tanggalWib, setTanggalWib] = useState(todayWib);
  const [catatan, setCatatan] = useState('');

  const [step, setStep] = useState<Step>('isi');
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasil, setHasil] = useState<HasilSimpan | null>(null);

  const formRef = useRef<HTMLFormElement>(null);

  // ---------- Pemilihan ----------
  const stokGudangDari = (stokList: SaldoStok[], exceptBatch: string) =>
    urutKadaluarsa(
      stokList.filter(
        (s) =>
          s.lokasiId === 'gudang' &&
          s.jumlah > 0 &&
          s.batchId !== exceptBatch &&
          !keteranganKadaluarsa(s.tglKadaluarsa).lewat
      )
    );

  /** Pengganti awal: batch gudang dengan varian yang sama dan kadaluarsa paling dekat (yang belum lewat). */
  const pilihPenggantiAwal = (stokList: SaldoStok[], lama: SaldoStok | undefined) => {
    const kandidat = stokGudangDari(stokList, lama?.batchId || '');
    const sama = lama?.varianId ? kandidat.find((s) => s.varianId === lama.varianId) : undefined;
    setBatchBaruId(sama?.batchId || '');
    setKirimGanti(kandidat.length > 0);
  };

  const pilihBatchLama = (stokList: SaldoStok[], id: string, targetToko: string) => {
    setBatchLamaId(id);
    setQtyTarik('');
    setQtyGanti('');
    setGantiDiubah(false);
    setStatusSisa(null);
    setShowErrors(false);
    const lama = stokList.find((s) => s.batchId === id && s.lokasiId === targetToko);
    pilihPenggantiAwal(stokList, lama);
  };

  const pilihToko = (stokList: SaldoStok[], id: string, preferBatch = '') => {
    setTokoId(id);
    const stokToko = stokList.filter((s) => s.lokasiId === id && s.jumlah > 0);
    const awal =
      preferBatch && stokToko.some((s) => s.batchId === preferBatch)
        ? preferBatch
        : stokToko.length === 1
          ? stokToko[0].batchId
          : '';
    pilihBatchLama(stokList, awal, id);
  };

  // ---------- Muat data ----------
  const fetchData = () =>
    Promise.all([getMitraList(), getSaldoStokList(), getVarianList(), getKejadianList()]);

  const applyData = ([m, s, v, k]: Awaited<ReturnType<typeof fetchData>>, targetToko: string, preferBatch: string) => {
    setMitraList(m);
    setAllSaldoStok(s);
    setVarianList(v);
    // Harga titip terakhir diambil dari catatan yang masih berlaku, bukan yang sudah dibatalkan.
    setKejadianList(kejadianEfektif(k));
    if (targetToko && m.some((item) => item.id === targetToko)) pilihToko(s, targetToko, preferBatch);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchData();
        if (active) applyData(data, urlTokoId, urlBatchLamaId);
      } catch (e) {
        console.error(e);
        if (active) setLoadError(PESAN_GAGAL_MUAT);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // fetchData/applyData hanya memakai setter state yang stabil
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTokoId, urlBatchLamaId]);

  const loadData = async (keepTokoId: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      applyData(await fetchData(), keepTokoId, '');
    } catch (e) {
      console.error(e);
      setLoadError(PESAN_GAGAL_MUAT);
    } finally {
      setLoading(false);
    }
  };

  // ---------- Data turunan ----------
  const tokoPilihan = mitraList.filter((m) => m.aktif || m.id === tokoId);
  const stokTotalToko = (id: string) =>
    allSaldoStok.filter((s) => s.lokasiId === id && s.jumlah > 0).reduce((n, s) => n + s.jumlah, 0);

  const selectedToko = mitraList.find((m) => m.id === tokoId);
  const stokDiToko = urutKadaluarsa(allSaldoStok.filter((s) => s.lokasiId === tokoId && s.jumlah > 0));
  const itemLama = stokDiToko.find((s) => s.batchId === batchLamaId);
  const kadLama = itemLama ? keteranganKadaluarsa(itemLama.tglKadaluarsa) : null;

  const stokGudang = stokGudangDari(allSaldoStok, batchLamaId);
  const itemBaru = stokGudang.find((s) => s.batchId === batchBaruId);
  const adaGanti = kirimGanti && stokGudang.length > 0;

  const tarik = qtyTarik === '' ? 0 : parseInt(qtyTarik, 10);
  const ganti = adaGanti ? (qtyGanti === '' ? 0 : parseInt(qtyGanti, 10)) : 0;
  const sisaLamaDiToko = (itemLama?.jumlah ?? 0) - tarik;
  const sisaBaruDiGudang = (itemBaru?.jumlah ?? 0) - ganti;

  // Nilai barang dibuang memakai harga saat titip (PRD: nilai menurut harga saat itu), bukan harga katalog terkini.
  const harga = (() => {
    if (!itemLama) return { nilai: 0, sumber: 'tidak_ada' as const };
    const titip = kejadianList.find(
      (k) => k.jenis === 'titip' && k.tokoId === tokoId && k.baris.some((b) => b.batchId === itemLama.batchId)
    );
    const baris = titip?.baris.find((b) => b.batchId === itemLama.batchId);
    if (baris && baris.hargaSnapshot > 0) return { nilai: baris.hargaSnapshot, sumber: 'titip' as const };
    const varian = varianList.find((v) => v.id === itemLama.varianId);
    if (varian && varian.hargaBawaan > 0) return { nilai: varian.hargaBawaan, sumber: 'katalog' as const };
    return { nilai: 0, sumber: 'tidak_ada' as const };
  })();
  const nilaiDibuang = statusSisa === 'dibuang' ? tarik * harga.nilai : 0;

  // ---------- Validasi ----------
  const errors: Record<string, string> = {};
  if (!selectedToko) errors.toko = 'Pilih toko tempat barang ditarik.';
  else if (!itemLama && stokDiToko.length > 0) errors.lama = 'Pilih batch yang ditarik.';
  if (itemLama) {
    if (tarik <= 0) errors.tarik = 'Isi jumlah yang ditarik.';
    else if (tarik > itemLama.jumlah) errors.tarik = `Di toko hanya ada ${itemLama.jumlah} bks batch ini.`;
    if (!statusSisa) errors.tujuan = 'Pilih: kembali ke gudang atau dibuang.';
    if (adaGanti) {
      if (!itemBaru) errors.baru = 'Pilih batch pengganti, atau pilih "Tarik saja".';
      else if (ganti <= 0) errors.ganti = 'Isi jumlah pengganti, atau pilih "Tarik saja".';
      else if (ganti > itemBaru.jumlah) errors.ganti = `Di gudang hanya ada ${itemBaru.jumlah} bks batch ini.`;
    }
  }
  if (!tanggalWib) errors.tanggal = 'Isi tanggal.';
  else if (tanggalWib > todayWib) errors.tanggal = 'Tanggal tidak boleh di masa depan.';
  const formValid = Object.keys(errors).length === 0;
  const err = (key: string) => (showErrors ? errors[key] : undefined);

  // ---------- Aksi ----------
  const handleQtyTarik = (v: string) => {
    setQtyTarik(v);
    if (!gantiDiubah) setQtyGanti(v); // pengganti mengikuti 1:1 sampai diubah sendiri
  };

  const handlePeriksa = (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setSubmitError(null);
    if (formValid) setStep('periksa');
    else fokusIsianBermasalah(formRef.current);
  };

  const handleSimpan = async () => {
    if (!selectedToko || !itemLama || !statusSisa || !formValid || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await executeTarikGanti({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        batchLamaId: itemLama.batchId,
        namaItemLama: itemLama.namaItemSnapshot,
        qtyTarik: tarik,
        statusSisa,
        batchBaruId: adaGanti && itemBaru ? itemBaru.batchId : '',
        namaItemBaru: adaGanti && itemBaru ? itemBaru.namaItemSnapshot : '',
        tglKadaluarsaBaru: adaGanti && itemBaru ? itemBaru.tglKadaluarsa : '',
        varianBaruId: adaGanti && itemBaru ? itemBaru.varianId : '',
        qtyGanti: ganti,
        hargaSnapshotLama: harga.nilai,
        tanggalWib,
        catatan: catatan.trim(),
      });
      setHasil({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        namaLama: itemLama.namaItemSnapshot,
        tarik,
        tujuan: statusSisa,
        namaBaru: adaGanti && itemBaru ? itemBaru.namaItemSnapshot : '',
        ganti,
        sisaBatchDiToko: stokDiToko.filter((s) => s.batchId !== itemLama.batchId).length + (sisaLamaDiToko > 0 ? 1 : 0),
      });
      setStep('selesai');
    } catch (e: unknown) {
      const pesan = e instanceof Error ? e.message : '';
      setSubmitError(
        pesan ? `Belum tersimpan: ${pesan}` : 'Belum tersimpan karena koneksi bermasalah. Isian Anda masih utuh, coba lagi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLagi = async () => {
    const id = hasil?.tokoId || '';
    setHasil(null);
    setCatatan('');
    setStep('isi');
    await loadData(id);
  };

  // ---------- Render ----------
  if (loading && mitraList.length === 0 && !loadError) {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <Kepala />
        <Memuat teks={PESAN_MEMUAT} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <Kepala />
        <GagalMuat pesan={loadError} onCobaLagi={() => loadData(tokoId)} />
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <Kepala />

      {step === 'selesai' && hasil && (
        <PanelSelesai
          judul={`Tersimpan untuk ${hasil.namaToko}`}
          keterangan="Tagihan toko tidak berubah."
          aksi={
            <>
              {hasil.sisaBatchDiToko > 0 && (
                <Button size="lg" onClick={handleLagi}>
                  Tarik barang lain di toko ini
                </Button>
              )}
              <Link href={`/mitra/${hasil.tokoId}`} className={buttonClass({ variant: 'outline', size: 'lg' })}>
                Lihat detail toko
              </Link>
              <Link href={FITUR.beranda.href} className={buttonClass({ variant: 'ghost', size: 'lg' })}>
                Selesai, ke beranda
              </Link>
            </>
          }
        >
          <Rincian>
            <BarisRincian label="Ditarik">
              {hasil.tarik} bks {hasil.namaLama} → {TUJUAN_TARIKAN[hasil.tujuan]}
            </BarisRincian>
            <BarisRincian label="Pengganti">
              {hasil.ganti > 0 ? `${hasil.ganti} bks ${hasil.namaBaru}` : 'tidak ada'}
            </BarisRincian>
          </Rincian>
        </PanelSelesai>
      )}

      {step === 'periksa' && selectedToko && itemLama && statusSisa && (
        <PanelPeriksa
          peringatan="Catatan yang sudah disimpan tidak bisa dihapus."
          error={submitError}
          pemulihan={
            <button
              type="button"
              onClick={() => {
                setStep('isi');
                loadData(tokoId);
              }}
              className="font-semibold underline underline-offset-2"
            >
              Muat ulang stok toko ini
            </button>
          }
          onUbah={() => setStep('isi')}
          onSimpan={handleSimpan}
          menyimpan={submitting}
        >
          <Rincian>
            <BarisRincian label="Toko">{selectedToko.namaToko}</BarisRincian>
            <BarisRincian label="Ditarik">
              {tarik} bks {itemLama.namaItemSnapshot}
              <span className="block text-xs font-normal text-gray-600">{kadLama?.teks}</span>
            </BarisRincian>
            <BarisRincian
              label="Dibawa ke"
              nilaiClassName={statusSisa === 'dibuang' ? 'font-bold text-rose-700' : 'font-semibold text-gray-900'}
            >
              {TUJUAN_TARIKAN[statusSisa]}
            </BarisRincian>
            {nilaiDibuang > 0 && (
              <BarisRincian label="Nilai barang dibuang" nilaiClassName="font-semibold text-rose-700">
                {formatRupiah(nilaiDibuang)}
              </BarisRincian>
            )}
            <BarisRincian label="Pengganti dikirim">
              {ganti > 0 && itemBaru ? (
                <>
                  {ganti} bks {itemBaru.namaItemSnapshot}
                  <span className="block text-xs font-normal text-gray-600">
                    {keteranganKadaluarsa(itemBaru.tglKadaluarsa).teks}
                  </span>
                </>
              ) : (
                'tidak ada (tarik saja)'
              )}
            </BarisRincian>
            <BarisRincian label="Batch lama tersisa di toko">{sisaLamaDiToko} bks</BarisRincian>
            <BarisRincian label="Tanggal">{formatDateIndo(tanggalWib, 'dddd, D MMM YYYY')}</BarisRincian>
            {catatan.trim() && (
              <BarisRincian label="Catatan" nilaiClassName="text-gray-900">
                {catatan.trim()}
              </BarisRincian>
            )}
            <BarisRincian label="Tagihan toko" nilaiClassName="font-semibold text-emerald-800">
              tidak berubah
            </BarisRincian>
          </Rincian>
        </PanelPeriksa>
      )}

      {step === 'isi' && (
        <form ref={formRef} onSubmit={handlePeriksa} noValidate className="space-y-5">
          <Card className="space-y-4">
            {tokoPilihan.length === 0 ? (
              <KosongToko sebelum="menarik barang" />
            ) : (
              <div>
                <Select
                  id="tg-toko"
                  label="Toko"
                  value={tokoId}
                  onChange={(e) => pilihToko(allSaldoStok, e.target.value)}
                  error={err('toko')}
                >
                  <option value="">Pilih toko…</option>
                  {tokoPilihan.map((m) => {
                    const n = stokTotalToko(m.id);
                    return (
                      <option key={m.id} value={m.id}>
                        {m.namaToko} · {n > 0 ? `${n} bks` : 'kosong'}
                        {m.modelBayarBawaan === 'sesuai_laku' ? ' · sesuai laku' : ''}
                      </option>
                    );
                  })}
                </Select>
                {selectedToko?.modelBayarBawaan === 'sesuai_laku' && (
                  <p className="mt-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    Toko ini biasanya bayar sesuai laku. Untuk titipan sesuai laku, tarik barang lewat{' '}
                    <Link href={`${FITUR.hitungUlang.href}?tokoId=${selectedToko.id}`} className="font-semibold underline">
                      {FITUR.hitungUlang.nama}
                    </Link>{' '}
                    agar barang yang laku ikut ditagih. Halaman ini untuk titipan yang sudah dibayar di awal.
                  </p>
                )}
              </div>
            )}

            {selectedToko && stokDiToko.length === 0 && (
              <div className="p-4 bg-gray-50 rounded-xl text-center text-sm text-gray-700 space-y-1">
                <p>Tidak ada barang titipan di {selectedToko.namaToko}.</p>
                <Link
                  href={`${FITUR.titip.href}?tokoId=${selectedToko.id}`}
                  className="font-semibold text-emerald-700 underline underline-offset-2"
                >
                  Titip barang ke toko ini
                </Link>
              </div>
            )}
          </Card>

          {selectedToko && stokDiToko.length > 0 && (
            <>
              <Card className="space-y-4">
                <h2 className="text-base font-bold text-gray-900">Barang yang ditarik</h2>
                <div>
                  <Select
                    id="tg-lama"
                    label="Batch di toko"
                    value={batchLamaId}
                    onChange={(e) => pilihBatchLama(allSaldoStok, e.target.value, tokoId)}
                    error={err('lama')}
                    describedBy={itemLama ? 'tg-lama-info' : undefined}
                  >
                    {stokDiToko.length > 1 && <option value="">Pilih batch… ({stokDiToko.length} batch)</option>}
                    {stokDiToko.map((s) => (
                      <option key={s.batchId} value={s.batchId}>
                        {s.namaItemSnapshot} · {keteranganKadaluarsa(s.tglKadaluarsa).pendek} · {s.jumlah} bks
                      </option>
                    ))}
                  </Select>
                  {itemLama && kadLama && (
                    <p id="tg-lama-info" className="mt-2 text-sm text-gray-700">
                      Di toko: <span className="font-bold tabular-nums">{itemLama.jumlah} bks</span>
                      <span className="text-gray-500" aria-hidden="true">
                        {' '}
                        ·{' '}
                      </span>
                      <span className={kadLama.kelas}>{kadLama.teks}</span>
                    </p>
                  )}
                </div>

                {itemLama && (
                  <>
                    <JumlahInput
                      id="tg-tarik"
                      label="Jumlah ditarik"
                      value={qtyTarik}
                      onChange={handleQtyTarik}
                      error={err('tarik')}
                      pilihan={[{ nilai: itemLama.jumlah, label: `Tarik semua (${itemLama.jumlah} bks)` }]}
                    />

                    <PilihanKartu
                      name="tg-tujuan"
                      legend="Barang yang ditarik dibawa ke"
                      opsi={OPSI_TUJUAN_TARIKAN}
                      value={statusSisa}
                      onChange={setStatusSisa}
                      error={err('tujuan')}
                    >
                      {!statusSisa && kadLama?.lewat && (
                        <p className="mt-2 text-xs text-gray-700">Batch ini sudah kadaluarsa, biasanya dibuang.</p>
                      )}
                      {statusSisa === 'kembali_ke_gudang' && kadLama?.lewat && (
                        <p className="mt-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                          Batch ini sudah kadaluarsa. Yakin masih layak masuk gudang?
                        </p>
                      )}
                      {statusSisa === 'dibuang' && tarik > 0 && (
                        <p className="mt-2 text-xs text-rose-800">
                          {harga.sumber === 'tidak_ada'
                            ? 'Harga batch ini tidak ditemukan, jadi nilai barang dibuang tercatat Rp 0.'
                            : `Nilai barang dibuang ${formatRupiah(nilaiDibuang)} (${tarik} × ${formatRupiah(harga.nilai)}, ${
                                harga.sumber === 'titip' ? 'harga saat titip' : 'harga katalog'
                              }) masuk laporan barang buang.`}
                        </p>
                      )}
                    </PilihanKartu>
                  </>
                )}
              </Card>

              {itemLama && (
                <Card className="space-y-4">
                  <h2 className="text-base font-bold text-gray-900">Pengganti dari gudang</h2>
                  {stokGudang.length === 0 ? (
                    <p className="text-sm text-gray-700 bg-gray-50 rounded-xl p-3">
                      Gudang tidak punya batch layak kirim, jadi ini dicatat sebagai tarik saja.{' '}
                      <Link href={FITUR.batch.href} className="font-semibold text-emerald-700 underline underline-offset-2">
                        Catat produksi baru
                      </Link>
                    </p>
                  ) : (
                    <>
                      <PilihanKartu<Pengganti>
                        name="tg-pengganti"
                        legend="Kirim barang pengganti?"
                        legendTersembunyi
                        opsi={OPSI_PENGGANTI}
                        value={kirimGanti ? 'kirim' : 'tarik_saja'}
                        onChange={(v) => setKirimGanti(v === 'kirim')}
                      />

                      {adaGanti && (
                        <>
                          <div>
                            <Select
                              id="tg-baru"
                              label="Batch pengganti"
                              value={batchBaruId}
                              onChange={(e) => setBatchBaruId(e.target.value)}
                              error={err('baru')}
                              describedBy={
                                itemBaru && itemLama.varianId && itemBaru.varianId !== itemLama.varianId
                                  ? 'tg-baru-beda'
                                  : undefined
                              }
                            >
                              <option value="">Pilih batch…</option>
                              {stokGudang.map((s) => (
                                <option key={s.batchId} value={s.batchId}>
                                  {s.namaItemSnapshot} · {keteranganKadaluarsa(s.tglKadaluarsa).pendek} · {s.jumlah} bks
                                  {itemLama.varianId && s.varianId === itemLama.varianId ? ' · sama' : ''}
                                </option>
                              ))}
                            </Select>
                            {itemBaru && itemLama.varianId && itemBaru.varianId !== itemLama.varianId && (
                              <p id="tg-baru-beda" className="mt-2 text-xs text-amber-900">
                                Pengganti ini beda jenis dengan barang yang ditarik.
                              </p>
                            )}
                          </div>
                          <JumlahInput
                            id="tg-ganti"
                            label="Jumlah pengganti"
                            value={qtyGanti}
                            onChange={(v) => {
                              setQtyGanti(v);
                              setGantiDiubah(true);
                            }}
                            error={err('ganti')}
                            hint={gantiDiubah ? undefined : 'Mengikuti jumlah ditarik. Ubah bila berbeda.'}
                          />
                        </>
                      )}
                    </>
                  )}

                  <div aria-live="polite">
                    <Rincian kotak>
                      <BarisRincian
                        label="Batch lama di toko"
                        nilaiClassName={sisaLamaDiToko < 0 ? 'font-bold text-red-700' : 'font-semibold text-gray-900'}
                      >
                        {itemLama.jumlah} → {sisaLamaDiToko} bks
                      </BarisRincian>
                      {adaGanti && itemBaru && (
                        <BarisRincian
                          label="Pengganti di gudang"
                          nilaiClassName={
                            sisaBaruDiGudang < 0 ? 'font-bold text-red-700' : 'font-semibold text-gray-900'
                          }
                        >
                          {itemBaru.jumlah} → {sisaBaruDiGudang} bks
                        </BarisRincian>
                      )}
                      <BarisRincian label="Tagihan toko" nilaiClassName="font-semibold text-emerald-800">
                        tidak berubah
                      </BarisRincian>
                    </Rincian>
                  </div>
                </Card>
              )}

              {itemLama && (
                <Card className="space-y-4">
                  <Input
                    id="tg-tanggal"
                    label="Tanggal"
                    type="date"
                    max={todayWib}
                    value={tanggalWib}
                    onChange={(e) => setTanggalWib(e.target.value)}
                    error={err('tanggal')}
                  />
                  <Input
                    id="tg-catatan"
                    label="Catatan (opsional)"
                    placeholder="Contoh: 3 bungkus kemasan sobek"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    maxLength={200}
                  />
                </Card>
              )}

              {showErrors && !formValid && (
                <p className="text-sm text-red-700 font-medium" role="alert">
                  Masih ada yang perlu diperbaiki di atas.
                </p>
              )}

              {itemLama && (
                <Button type="submit" size="lg" className="w-full gap-2">
                  Periksa sebelum simpan
                  <ArrowRight aria-hidden="true" className="w-5 h-5" />
                </Button>
              )}
            </>
          )}
        </form>
      )}
    </div>
  );
}

export default function TarikGantiPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-xl mx-auto space-y-6">
          <Kepala />
          <Memuat teks={PESAN_MEMUAT} />
        </div>
      }
    >
      <TarikGantiForm />
    </Suspense>
  );
}
