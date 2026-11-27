'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  getProdukList,
  getVarianList,
  getBatchList,
  getSaldoStokList,
  getKejadianList,
} from '@/lib/services/storageService';
import { executeProduksi } from '@/lib/services/transactionEngine';
import { generateBatchId } from '@/lib/services/batchGenerator';
import { Produk, VarianKemasan, BatchProduksi, SaldoStok } from '@/types';
import { getWibDate, formatDateIndo, getDaysUntilExpiry } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button, buttonClass } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { KontenDimuat, pesanGagalMuat } from '@/components/ui/AlurTransaksi';
import { FITUR } from '@/lib/istilah';
import { petaPembatalan } from '@/lib/services/koreksi';
import {
  Plus,
  Layers,
  AlertTriangle,
  Package,
} from 'lucide-react';

export default function BatchPage() {
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [varianList, setVarianList] = useState<VarianKemasan[]>([]);
  const [batchList, setBatchList] = useState<BatchProduksi[]>([]);
  const [saldoStokList, setSaldoStokList] = useState<SaldoStok[]>([]);
  const [dimuat, setDimuat] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form Catat Produksi State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedVarianId, setSelectedVarianId] = useState('');
  const [jumlahProduksi, setJumlahProduksi] = useState('50');
  const [tglProduksi, setTglProduksi] = useState(getWibDate().format('YYYY-MM-DD'));
  const [tglKadaluarsa, setTglKadaluarsa] = useState(
    getWibDate().add(90, 'day').format('YYYY-MM-DD')
  );
  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  /** Ambil data dari server; state baru diubah setelah data (atau kegagalan) datang. */
  const ambilData = async (): Promise<() => void> => {
    try {
      const [p, v, b, s, k] = await Promise.all([
        getProdukList(),
        getVarianList(),
        getBatchList(),
        getSaldoStokList(),
        getKejadianList(),
      ]);
      const batal = petaPembatalan(k);
      const batchBatal = new Set(
        k.filter((e) => e.jenis === 'produksi' && batal.has(e.id)).flatMap((e) => e.baris.map((x) => x.batchId))
      );
      return () => {
        setProdukList(p);
        setVarianList(v);
        setBatchList(b.filter((x) => !batchBatal.has(x.id)).sort((a, b) => b.createdAt - a.createdAt));
        setSaldoStokList(s);
        if (v.length > 0) setSelectedVarianId((prev) => prev || v[0].id);
        setDimuat(true);
        setLoadError(null);
      };
    } catch (e) {
      console.error(e);
      return () => {
        setLoadError(pesanGagalMuat('Data batch produksi'));
      };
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
  }, []);

  const handleProduksiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    const varian = varianList.find((v) => v.id === selectedVarianId);
    if (!varian) {
      setErrorMsg('Silakan pilih varian produk!');
      return;
    }

    const produk = produkList.find((p) => p.id === varian.produkId);
    const qty = parseInt(jumlahProduksi, 10);
    if (isNaN(qty) || qty <= 0) {
      setErrorMsg('Jumlah produksi harus lebih dari 0!');
      return;
    }

    setSubmitting(true);
    try {
      const countToday = batchList.filter((b) => b.tglProduksi === tglProduksi).length;
      const batchId = generateBatchId(tglProduksi, countToday + 1);

      const newBatch: BatchProduksi = {
        id: batchId,
        produkId: varian.produkId,
        varianId: varian.id,
        namaProdukSnapshot: produk ? produk.nama : 'Produk Snack',
        varianSnapshot: `${varian.jenisKemasan} (${varian.isi})`,
        tglProduksi,
        tglKadaluarsa,
        jumlahAwal: qty,
        createdAt: Date.now(),
      };

      await executeProduksi({
        batch: newBatch,
        catatan: catatan.trim() || '',
      });

      setIsModalOpen(false);
      setCatatan('');
      await loadData();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Gagal mencatat produksi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const getStokInfoForBatch = (batchId: string) => {
    const list = saldoStokList.filter((s) => s.batchId === batchId);
    const stokGudang = list.find((s) => s.lokasiId === 'gudang')?.jumlah || 0;
    const stokToko = list
      .filter((s) => s.lokasiId !== 'gudang')
      .reduce((acc, curr) => acc + curr.jumlah, 0);

    return { stokGudang, stokToko, total: stokGudang + stokToko };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{FITUR.batch.nama}</h1>
          <p className="text-xs sm:text-sm text-gray-500">
            Catat hasil produksi baru, tanggal kadaluarsa, dan pantau lokasi sebaran stok.
          </p>
        </div>
        <Button
          onClick={() => {
            setErrorMsg(null);
            setIsModalOpen(true);
          }}
          disabled={!dimuat}
          className="flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Produksi Baru</span>
        </Button>
      </div>

      {/* Grid Batch */}
      {(!dimuat || loadError) && (
        <KontenDimuat dimuat={dimuat} error={loadError} teksMemuat="Memuat data batch produksi…" onCobaLagi={loadData}>
          {null}
        </KontenDimuat>
      )}
      {!dimuat ? null : batchList.length === 0 ? (
        <Card className="text-center py-12">
          <Layers className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-800">Belum Ada Batch Produksi</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
            Catat hasil gorengan atau olahan kue yang baru selesai diproduksi untuk mengisi stok gudang.
          </p>
          <Button size="sm" onClick={() => setIsModalOpen(true)}>
            Catat Produksi Pertama
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {batchList.map((batch) => {
            const { stokGudang, stokToko, total } = getStokInfoForBatch(batch.id);
            const sisaHari = getDaysUntilExpiry(batch.tglKadaluarsa);
            const isExpired = sisaHari < 0;
            const isNearExpiry = sisaHari >= 0 && sisaHari <= 14;

            return (
              <Card key={batch.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <p className="font-mono text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md inline-block">
                        {batch.id}
                      </p>
                      <h2 className="text-base font-bold text-gray-900 mt-1">
                        {batch.namaProdukSnapshot}
                      </h2>
                      <p className="text-xs text-gray-500">{batch.varianSnapshot}</p>
                    </div>
                    {isExpired ? (
                      <Badge variant="red" size="sm">Kadaluarsa</Badge>
                    ) : isNearExpiry ? (
                      <Badge variant="yellow" size="sm">Sisa {sisaHari} Hari</Badge>
                    ) : (
                      <Badge variant="green" size="sm">Aman</Badge>
                    )}
                  </div>

                  {/* Dates */}
                  <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 bg-gray-50 p-2.5 rounded-xl mt-3">
                    <div>
                      <span className="text-[10px] text-gray-400 block uppercase font-bold">Produksi</span>
                      <span className="font-medium text-gray-800">{formatDateIndo(batch.tglProduksi)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block uppercase font-bold">Kadaluarsa</span>
                      <span className={`font-semibold ${isExpired ? 'text-red-600' : isNearExpiry ? 'text-amber-600' : 'text-gray-800'}`}>
                        {formatDateIndo(batch.tglKadaluarsa)}
                      </span>
                    </div>
                  </div>

                  {/* Stok Breakdown */}
                  <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-gray-100 text-center text-xs">
                    <div className="bg-gray-50 p-2 rounded-xl">
                      <span className="text-[10px] text-gray-400 block font-medium">Awal</span>
                      <span className="font-bold text-gray-700">{batch.jumlahAwal}</span>
                    </div>
                    <div className="bg-emerald-50/70 p-2 rounded-xl">
                      <span className="text-[10px] text-emerald-800 block font-medium">Di Gudang</span>
                      <span className="font-bold text-emerald-800">{stokGudang}</span>
                    </div>
                    <div className="bg-blue-50/70 p-2 rounded-xl">
                      <span className="text-[10px] text-blue-800 block font-medium">Di Toko</span>
                      <span className="font-bold text-blue-800">{stokToko}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                  <span>Total Sisa Fisik:</span>
                  <span className="font-bold text-gray-900">{total} bungkus</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* MODAL CATAT PRODUKSI BARU */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Catat Batch Produksi Baru"
      >
        {varianList.length === 0 ? (
          <div className="text-center py-6">
            <Package className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-xs text-gray-600 mb-3">
              Katalog belum memiliki produk atau varian kemasan.
            </p>
            <Link href={FITUR.katalog.href} className={buttonClass({ size: 'sm' })}>
              Buka {FITUR.katalog.nama}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleProduksiSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                Pilih Varian Produk
              </label>
              <select
                value={selectedVarianId}
                onChange={(e) => setSelectedVarianId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              >
                {varianList.map((v) => {
                  const prod = produkList.find((p) => p.id === v.produkId);
                  return (
                    <option key={v.id} value={v.id}>
                      {prod ? prod.nama : 'Produk'} - {v.jenisKemasan} ({v.isi})
                    </option>
                  );
                })}
              </select>
            </div>

            <Input
              label="Jumlah Produksi (Bungkus)"
              type="number"
              required
              min={1}
              value={jumlahProduksi}
              onChange={(e) => setJumlahProduksi(e.target.value)}
              helper="Stok ini akan langsung dimasukkan ke saldo gudang"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Tanggal Produksi"
                type="date"
                required
                value={tglProduksi}
                onChange={(e) => setTglProduksi(e.target.value)}
              />
              <Input
                label="Tanggal Kadaluarsa"
                type="date"
                required
                value={tglKadaluarsa}
                onChange={(e) => setTglKadaluarsa(e.target.value)}
              />
            </div>

            <Input
              label="Catatan Produksi (Opsional)"
              placeholder="Contoh: Produksi subuh, resep bumbu spesial"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
            />

            <div className="pt-2 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" loading={submitting}>
                Simpan & Masuk Gudang
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
