'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  getMitraList,
  getSaldoStokList,
  getKejadianList,
  getVarianList,
} from '@/lib/services/storageService';
import { executeHitungUlang } from '@/lib/services/transactionEngine';
import { Mitra, SaldoStok, Kejadian, VarianKemasan } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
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

interface HargaInfo {
  harga: number;
  sumber: 'titip' | 'katalog' | 'tidak_ada';
  tanggalTitip?: string;
}

interface HasilSimpan {
  namaToko: string;
  tokoId: string;
  namaItem: string;
  laku: number;
  ditarik: number;
  tujuan: TujuanTarikan | null;
  tetapDiToko: number;
  tagihan: number;
  sisaBatchLain: number;
}

const PESAN_MEMUAT = 'Memuat data toko dan stok…';
const PESAN_GAGAL_MUAT = 'Data toko dan stok gagal dimuat. Periksa koneksi internet lalu coba lagi.';

function Kepala() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">{FITUR.hitungUlang.nama}</h1>
      <p className="text-sm text-gray-600 mt-1">
        Untuk titipan sesuai laku. Catat berapa bungkus yang laku dan berapa yang Anda tarik. Tagihan hanya dari barang
        laku; sisanya tetap di toko.
      </p>
    </div>
  );
}

function HitungUlangForm() {
  const searchParams = useSearchParams();
  const urlTokoId = searchParams?.get('tokoId') || '';
  const urlBatchId = searchParams?.get('batchId') || '';

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [allSaldoStok, setAllSaldoStok] = useState<SaldoStok[]>([]);
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [varianList, setVarianList] = useState<VarianKemasan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form state: toko & batch tidak dipilih otomatis kecuali datang dari tautan.
  const [tokoId, setTokoId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [qtyLaku, setQtyLaku] = useState('');
  const [qtyTarik, setQtyTarik] = useState('0');
  const [statusSisa, setStatusSisa] = useState<TujuanTarikan | null>(null);
  const [setujuHargaKatalog, setSetujuHargaKatalog] = useState(false);
  const todayWib = getWibDate().format('YYYY-MM-DD');
  const [tanggalWib, setTanggalWib] = useState(todayWib);
  const [catatan, setCatatan] = useState('');

  const [step, setStep] = useState<Step>('isi');
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasil, setHasil] = useState<HasilSimpan | null>(null);

  const formRef = useRef<HTMLFormElement>(null);

  const resetHitungan = () => {
    setQtyLaku('');
    setQtyTarik('0');
    setStatusSisa(null);
    setSetujuHargaKatalog(false);
    setCatatan('');
    setShowErrors(false);
    setSubmitError(null);
  };

  /** Pilih toko lalu tentukan batch awal: dari tautan, atau otomatis jika hanya ada satu. */
  const pilihToko = (id: string, stokList: SaldoStok[], preferBatchId = '') => {
    setTokoId(id);
    resetHitungan();
    const stokToko = stokList.filter((s) => s.lokasiId === id && s.jumlah > 0);
    if (preferBatchId && stokToko.some((s) => s.batchId === preferBatchId)) {
      setBatchId(preferBatchId);
    } else if (stokToko.length === 1) {
      setBatchId(stokToko[0].batchId);
    } else {
      setBatchId('');
    }
  };

  const fetchData = () =>
    Promise.all([getMitraList(), getSaldoStokList(), getKejadianList(), getVarianList()]);

  /** Terapkan data; batch dari tautan hanya dipakai saat halaman pertama kali dibuka. */
  const applyData = (
    [m, s, k, v]: Awaited<ReturnType<typeof fetchData>>,
    targetToko: string,
    preferBatchId: string
  ) => {
    setMitraList(m);
    setAllSaldoStok(s);
    // Harga titip terakhir diambil dari catatan yang masih berlaku, bukan yang sudah dibatalkan.
    setKejadianList(kejadianEfektif(k));
    setVarianList(v);
    if (targetToko && m.some((item) => item.id === targetToko)) {
      pilihToko(targetToko, s, preferBatchId);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchData();
        if (active) applyData(data, urlTokoId, urlBatchId);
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
  }, [urlTokoId, urlBatchId]);

  const loadData = async (keepTokoId?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      applyData(await fetchData(), keepTokoId ?? '', '');
    } catch (e) {
      console.error(e);
      setLoadError(PESAN_GAGAL_MUAT);
    } finally {
      setLoading(false);
    }
  };

  // ---------- Data turunan ----------
  const selectedToko = mitraList.find((m) => m.id === tokoId);
  const tokoDipilih = mitraList.filter((m) => m.aktif || m.id === tokoId);
  const stokPerToko = (id: string) =>
    allSaldoStok.filter((s) => s.lokasiId === id && s.jumlah > 0).reduce((n, s) => n + s.jumlah, 0);

  const stokDiToko = urutKadaluarsa(allSaldoStok.filter((s) => s.lokasiId === tokoId && s.jumlah > 0));
  const selectedStok = stokDiToko.find((s) => s.batchId === batchId);
  const stokAwal = selectedStok?.jumlah ?? 0;
  const kadaluarsa = selectedStok ? keteranganKadaluarsa(selectedStok.tglKadaluarsa) : null;

  const hargaInfo: HargaInfo = (() => {
    if (!selectedStok) return { harga: 0, sumber: 'tidak_ada' };
    // kejadianList terurut terbaru dulu → titip terakhir batch ini ke toko ini
    const titip = kejadianList.find(
      (k) => k.jenis === 'titip' && k.tokoId === tokoId && k.baris.some((b) => b.batchId === selectedStok.batchId)
    );
    const baris = titip?.baris.find((b) => b.batchId === selectedStok.batchId);
    if (titip && baris && baris.hargaSnapshot > 0) {
      return { harga: baris.hargaSnapshot, sumber: 'titip', tanggalTitip: titip.tanggalWib };
    }
    const varian = varianList.find((v) => v.id === selectedStok.varianId);
    if (varian && varian.hargaBawaan > 0) return { harga: varian.hargaBawaan, sumber: 'katalog' };
    return { harga: 0, sumber: 'tidak_ada' };
  })();

  const laku = qtyLaku === '' ? NaN : parseInt(qtyLaku, 10);
  const tarik = qtyTarik === '' ? 0 : parseInt(qtyTarik, 10);
  const lakuValid = Number.isFinite(laku) ? laku : 0;
  const tetapDiToko = stokAwal - lakuValid - tarik;
  const tagihan = lakuValid * hargaInfo.harga;
  const nilaiDibuang = statusSisa === 'dibuang' ? tarik * hargaInfo.harga : 0;

  // ---------- Validasi ----------
  const errors: Record<string, string> = {};
  if (!selectedToko) errors.toko = 'Pilih toko yang sedang Anda hitung.';
  else if (selectedStok === undefined) errors.batch = 'Pilih batch yang sedang dihitung.';
  if (selectedStok) {
    if (!Number.isFinite(laku)) errors.laku = 'Isi jumlah laku. Tulis 0 jika belum ada yang laku.';
    if (tetapDiToko < 0) {
      errors.jumlah = `Laku + ditarik (${lakuValid + tarik} bks) melebihi stok di toko (${stokAwal} bks).`;
    }
    if (Number.isFinite(laku) && lakuValid + tarik === 0) {
      errors.jumlah = 'Belum ada yang laku maupun ditarik, jadi tidak ada yang perlu dicatat.';
    }
    if (tarik > 0 && !statusSisa) errors.tujuan = 'Pilih ke mana barang yang ditarik dibawa.';
    if (hargaInfo.sumber === 'tidak_ada' && lakuValid > 0) {
      errors.harga = 'Harga batch ini tidak ditemukan. Isi harga varian di Katalog dulu.';
    }
    if (hargaInfo.sumber === 'katalog' && lakuValid > 0 && !setujuHargaKatalog) {
      errors.harga = 'Centang persetujuan harga katalog sebelum lanjut.';
    }
  }
  if (!tanggalWib) errors.tanggal = 'Isi tanggal hitung.';
  else if (tanggalWib > todayWib) errors.tanggal = 'Tanggal hitung tidak boleh di masa depan.';
  const formValid = Object.keys(errors).length === 0;
  const err = (key: string) => (showErrors ? errors[key] : undefined);
  // Kolom yang ditandai saat laku + ditarik tidak cocok dengan stok: yang ditarik bila ada, selain itu laku.
  const jumlahSalahDi = err('jumlah') ? (tarik > 0 && tetapDiToko < 0 ? 'tarik' : 'laku') : null;
  const pesanJumlah = err('jumlah') ?? (tetapDiToko < 0 ? 'Melebihi stok di toko. Periksa lagi hitungan Anda.' : null);

  // ---------- Aksi ----------
  const handlePeriksa = (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setSubmitError(null);
    if (formValid) setStep('periksa');
    else fokusIsianBermasalah(formRef.current);
  };

  const handleSimpan = async () => {
    if (!selectedToko || !selectedStok || !formValid || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await executeHitungUlang({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        batchId: selectedStok.batchId,
        varianId: selectedStok.varianId,
        namaItem: selectedStok.namaItemSnapshot,
        hargaSnapshot: hargaInfo.harga,
        qtyLaku: lakuValid,
        qtySisa: tarik,
        // Engine butuh nilai; jika tidak ada yang ditarik, tujuan tidak berpengaruh pada stok.
        statusSisa: statusSisa ?? 'kembali_ke_gudang',
        tanggalWib,
        catatan: catatan.trim(),
      });
      setHasil({
        namaToko: selectedToko.namaToko,
        tokoId: selectedToko.id,
        namaItem: selectedStok.namaItemSnapshot,
        laku: lakuValid,
        ditarik: tarik,
        tujuan: tarik > 0 ? statusSisa : null,
        tetapDiToko,
        tagihan,
        sisaBatchLain: stokDiToko.filter((s) => s.batchId !== selectedStok.batchId).length,
      });
      setStep('selesai');
    } catch (e: unknown) {
      const pesan = e instanceof Error ? e.message : '';
      setSubmitError(
        pesan
          ? `Belum tersimpan: ${pesan}`
          : 'Belum tersimpan karena koneksi bermasalah. Data Anda masih utuh, coba simpan lagi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleHitungLagi = async () => {
    const id = hasil?.tokoId;
    setHasil(null);
    setStep('isi');
    await loadData(id);
  };

  // ---------- Render ----------
  if (loading && mitraList.length === 0) {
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
        <GagalMuat pesan={loadError} onCobaLagi={() => loadData(tokoId || undefined)} />
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <Kepala />

      {step === 'selesai' && hasil && (
        <PanelSelesai
          judul="Hitung ulang tersimpan"
          keterangan={`${hasil.namaToko} · ${hasil.namaItem}`}
          aksi={
            <>
              {hasil.sisaBatchLain > 0 && (
                <Button size="lg" onClick={handleHitungLagi}>
                  Hitung batch lain di toko ini ({hasil.sisaBatchLain} lagi)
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
            <BarisRincian label="Tagihan baru" nilaiClassName="font-bold text-emerald-800">
              {formatRupiah(hasil.tagihan)}
            </BarisRincian>
            {hasil.ditarik > 0 && hasil.tujuan && (
              <BarisRincian label="Ditarik">
                {hasil.ditarik} bks → {TUJUAN_TARIKAN[hasil.tujuan]}
              </BarisRincian>
            )}
            <BarisRincian label="Stok batch ini di toko sekarang">{hasil.tetapDiToko} bks</BarisRincian>
          </Rincian>
        </PanelSelesai>
      )}

      {step === 'periksa' && selectedToko && selectedStok && (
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
            <BarisRincian label="Barang">
              {selectedStok.namaItemSnapshot}
              <span className="block text-xs font-normal text-gray-600">{kadaluarsa?.teks}</span>
            </BarisRincian>
            <BarisRincian label="Di toko sebelum dihitung">{stokAwal} bks</BarisRincian>
            <BarisRincian label="Laku">{lakuValid} bks</BarisRincian>
            <BarisRincian label="Ditarik">
              {tarik > 0 && statusSisa ? `${tarik} bks → ${TUJUAN_TARIKAN[statusSisa]}` : 'tidak ada'}
            </BarisRincian>
            <BarisRincian label="Tetap di toko" nilaiClassName="font-bold text-gray-900">
              {tetapDiToko} bks
            </BarisRincian>
            <BarisRincian label="Tanggal hitung">{formatDateIndo(tanggalWib, 'dddd, D MMM YYYY')}</BarisRincian>
            {catatan.trim() && (
              <BarisRincian label="Catatan" nilaiClassName="text-gray-900">
                {catatan.trim()}
              </BarisRincian>
            )}
            {nilaiDibuang > 0 && (
              <BarisRincian label="Nilai barang dibuang" nilaiClassName="font-semibold text-rose-700">
                {formatRupiah(nilaiDibuang)}
              </BarisRincian>
            )}
            <div className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 pt-3">
              <dt className="font-bold text-gray-900">
                Tagihan baru
                <span className="block text-xs font-normal text-gray-600 tabular-nums">
                  {lakuValid} × {formatRupiah(hargaInfo.harga)}
                </span>
              </dt>
              <dd className="text-right text-xl font-bold text-emerald-800 tabular-nums">{formatRupiah(tagihan)}</dd>
            </div>
          </Rincian>
        </PanelPeriksa>
      )}

      {step === 'isi' && (
        <form ref={formRef} onSubmit={handlePeriksa} noValidate className="space-y-5">
          <Card className="space-y-4">
            {tokoDipilih.length === 0 ? (
              <KosongToko sebelum="menghitung ulang titipan" />
            ) : (
              <div>
                <Select
                  id="hitung-toko"
                  label="Toko"
                  value={tokoId}
                  onChange={(e) => pilihToko(e.target.value, allSaldoStok)}
                  error={err('toko')}
                >
                  <option value="">Pilih toko…</option>
                  {tokoDipilih.map((m) => {
                    const stok = stokPerToko(m.id);
                    return (
                      <option key={m.id} value={m.id}>
                        {m.namaToko} · {stok > 0 ? `${stok} bks` : 'kosong'}
                        {m.modelBayarBawaan === 'bayar_di_awal' ? ' · bayar di awal' : ''}
                      </option>
                    );
                  })}
                </Select>
                {selectedToko?.modelBayarBawaan === 'bayar_di_awal' && (
                  <p className="mt-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    Toko ini biasanya bayar di awal. Hitung ulang hanya untuk titipan sesuai laku; untuk barang
                    kadaluarsa yang sudah dibayar, pakai{' '}
                    <Link href={`${FITUR.tarikGanti.href}?tokoId=${selectedToko.id}`} className="font-semibold underline">
                      {FITUR.tarikGanti.nama}
                    </Link>
                    .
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

            {selectedToko && stokDiToko.length > 0 && (
              <div>
                <Select
                  id="hitung-batch"
                  label="Batch yang dihitung"
                  value={batchId}
                  onChange={(e) => {
                    setBatchId(e.target.value);
                    resetHitungan();
                  }}
                  error={err('batch')}
                  describedBy={selectedStok ? 'hitung-batch-info' : undefined}
                >
                  {stokDiToko.length > 1 && <option value="">Pilih batch… ({stokDiToko.length} batch)</option>}
                  {stokDiToko.map((s) => (
                    <option key={s.batchId} value={s.batchId}>
                      {s.namaItemSnapshot} · {keteranganKadaluarsa(s.tglKadaluarsa).pendek} · {s.jumlah} bks
                    </option>
                  ))}
                </Select>
                {selectedStok && kadaluarsa && (
                  <p id="hitung-batch-info" className="mt-2 text-sm text-gray-700">
                    Di toko menurut catatan: <span className="font-bold tabular-nums">{stokAwal} bks</span>
                    <span className="text-gray-500" aria-hidden="true">
                      {' '}
                      ·{' '}
                    </span>
                    <span className={kadaluarsa.kelas}>{kadaluarsa.teks}</span>
                  </p>
                )}
              </div>
            )}
          </Card>

          {selectedStok && (
            <>
              <Card className="space-y-5">
                <JumlahInput
                  id="hitung-laku"
                  label="Laku sejak hitung terakhir"
                  tone="masuk"
                  value={qtyLaku}
                  onChange={setQtyLaku}
                  error={err('laku')}
                  invalid={jumlahSalahDi === 'laku'}
                  describedBy={jumlahSalahDi === 'laku' ? 'hitung-jumlah-pesan' : undefined}
                  hint="Jumlah ini yang ditagihkan ke toko."
                  pilihan={[
                    {
                      nilai: stokAwal,
                      label: `Semua laku (${stokAwal} bks)`,
                      onPilih: () => {
                        setQtyLaku(String(stokAwal));
                        setQtyTarik('0');
                        setStatusSisa(null);
                      },
                    },
                  ]}
                />

                <JumlahInput
                  id="hitung-tarik"
                  label="Ditarik dari toko hari ini"
                  value={qtyTarik}
                  onChange={(v) => {
                    setQtyTarik(v);
                    if (v === '' || v === '0') setStatusSisa(null);
                  }}
                  invalid={jumlahSalahDi === 'tarik'}
                  describedBy={jumlahSalahDi === 'tarik' ? 'hitung-jumlah-pesan' : undefined}
                  hint="Hanya barang yang Anda bawa pulang. Biarkan 0 jika sisanya tetap di rak."
                  pilihan={
                    Number.isFinite(laku) && stokAwal - lakuValid > 0
                      ? [{ nilai: stokAwal - lakuValid, label: `Tarik semua sisa (${stokAwal - lakuValid} bks)` }]
                      : undefined
                  }
                />

                {tarik > 0 && (
                  <PilihanKartu
                    name="hitung-tujuan"
                    legend={`${tarik} bks yang ditarik dibawa ke`}
                    opsi={OPSI_TUJUAN_TARIKAN}
                    value={statusSisa}
                    onChange={setStatusSisa}
                    error={err('tujuan')}
                  >
                    {statusSisa === 'dibuang' && hargaInfo.harga > 0 && (
                      <p className="mt-2 text-xs text-rose-800">
                        Nilai barang dibuang {formatRupiah(nilaiDibuang)} masuk laporan barang buang. Tidak ditagihkan
                        ke toko.
                      </p>
                    )}
                  </PilihanKartu>
                )}

                {/* Hasil stok langsung terlihat: inilah yang mencegah stok rak ikut tertarik tanpa sadar */}
                <div
                  className={`rounded-xl border p-3 ${
                    tetapDiToko < 0 ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-gray-50'
                  }`}
                  aria-live="polite"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold text-gray-800">Tetap di toko</span>
                    <span
                      className={`text-2xl font-bold tabular-nums ${tetapDiToko < 0 ? 'text-red-700' : 'text-gray-900'}`}
                    >
                      {tetapDiToko} bks
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 tabular-nums mt-0.5">
                    {stokAwal} di toko − {lakuValid} laku − {tarik} ditarik
                  </p>
                  {pesanJumlah && (
                    <p id="hitung-jumlah-pesan" className="mt-1 text-xs text-red-700 font-medium">
                      {pesanJumlah}
                    </p>
                  )}
                </div>
              </Card>

              <Card className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm text-gray-700">Harga per bungkus</span>
                  <span className="text-base font-bold text-gray-900 tabular-nums">
                    {hargaInfo.harga > 0 ? formatRupiah(hargaInfo.harga) : '—'}
                  </span>
                </div>
                {hargaInfo.sumber === 'titip' && (
                  <p className="text-xs text-gray-600 -mt-2">
                    Harga saat titip {formatDateIndo(hargaInfo.tanggalTitip || '')}. Perubahan harga katalog tidak
                    memengaruhi tagihan ini.
                  </p>
                )}
                {hargaInfo.sumber === 'katalog' && (
                  <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-2">
                    <p>
                      Catatan titip batch ini ke toko ini tidak ditemukan, jadi harga diambil dari katalog. Pastikan
                      harga ini sama dengan saat barang dititipkan.
                    </p>
                    <label className="flex items-start gap-2 font-semibold min-h-6 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={setujuHargaKatalog}
                        onChange={(e) => setSetujuHargaKatalog(e.target.checked)}
                        aria-invalid={err('harga') ? true : undefined}
                        aria-describedby={err('harga') ? 'hitung-harga-error' : undefined}
                        className="mt-0.5 w-4 h-4 shrink-0 accent-emerald-600"
                      />
                      Pakai {formatRupiah(hargaInfo.harga)} untuk tagihan ini
                    </label>
                    {err('harga') && (
                      <p id="hitung-harga-error" className="text-xs text-red-700 font-medium">
                        {err('harga')}
                      </p>
                    )}
                  </div>
                )}
                {hargaInfo.sumber === 'tidak_ada' && (
                  <p
                    tabIndex={-1}
                    data-galat={err('harga') ? true : undefined}
                    className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-2.5 outline-none"
                  >
                    Harga batch ini tidak ditemukan.{' '}
                    <Link href={FITUR.katalog.href} className="font-semibold underline">
                      Isi harga di {FITUR.katalog.nama}
                    </Link>{' '}
                    sebelum mencatat barang laku.
                  </p>
                )}
                <div className="flex items-baseline justify-between gap-3 pt-3 border-t border-gray-200">
                  <span>
                    <span className="block text-sm font-bold text-gray-900">Tagihan baru</span>
                    <span className="block text-xs text-gray-600 tabular-nums">
                      {lakuValid} laku × {formatRupiah(hargaInfo.harga)}
                    </span>
                  </span>
                  <span className="text-xl font-bold text-emerald-800 tabular-nums">{formatRupiah(tagihan)}</span>
                </div>
              </Card>

              <Card className="space-y-4">
                <Input
                  id="hitung-tanggal"
                  label="Tanggal hitung"
                  type="date"
                  max={todayWib}
                  value={tanggalWib}
                  onChange={(e) => setTanggalWib(e.target.value)}
                  error={err('tanggal')}
                />
                <Input
                  id="hitung-catatan"
                  label="Catatan (opsional)"
                  placeholder="Contoh: 2 bungkus penyok ikut ditarik"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  maxLength={200}
                />
              </Card>

              {showErrors && !formValid && (
                <p className="text-sm text-red-700 font-medium" role="alert">
                  Masih ada yang perlu diperbaiki di atas.
                </p>
              )}

              <Button type="submit" size="lg" className="w-full gap-2">
                Periksa sebelum simpan
                <ArrowRight aria-hidden="true" className="w-5 h-5" />
              </Button>
            </>
          )}
        </form>
      )}
    </div>
  );
}

export default function HitungUlangPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-xl mx-auto space-y-6">
          <Kepala />
          <Memuat teks={PESAN_MEMUAT} />
        </div>
      }
    >
      <HitungUlangForm />
    </Suspense>
  );
}
