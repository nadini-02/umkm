'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  getMitraList,
  getSaldoTagihanList,
} from '@/lib/services/storageService';
import { executePembayaran } from '@/lib/services/transactionEngine';
import { Mitra, SaldoTagihan } from '@/types';
import { formatRupiah, parseRupiah } from '@/lib/utils/currency';
import { getWibDate } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Wallet, Store, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react';

function PembayaranForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTokoId = searchParams?.get('tokoId') || '';

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [tagihanList, setTagihanList] = useState<SaldoTagihan[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [tokoId, setTokoId] = useState(preselectedTokoId);
  const [nominalBayar, setNominalBayar] = useState('');
  const [tanggalWib, setTanggalWib] = useState(getWibDate().format('YYYY-MM-DD'));
  const [catatan, setCatatan] = useState('Tunai');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [m, t] = await Promise.all([getMitraList(), getSaldoTagihanList()]);
      setMitraList(m.filter((item) => item.aktif));
      setTagihanList(t);

      if (preselectedTokoId) {
        setTokoId(preselectedTokoId);
        const tag = t.find((item) => item.tokoId === preselectedTokoId);
        if (tag && tag.tagihanTerbuka > 0) {
          setNominalBayar(String(tag.tagihanTerbuka));
        }
      } else if (m.length > 0) {
        setTokoId(m[0].id);
        const tag = t.find((item) => item.tokoId === m[0].id);
        if (tag && tag.tagihanTerbuka > 0) {
          setNominalBayar(String(tag.tagihanTerbuka));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [preselectedTokoId]);

  const handleTokoChange = (newTokoId: string) => {
    setTokoId(newTokoId);
    const tag = tagihanList.find((item) => item.tokoId === newTokoId);
    if (tag && tag.tagihanTerbuka > 0) {
      setNominalBayar(String(tag.tagihanTerbuka));
    } else {
      setNominalBayar('');
    }
  };

  const selectedToko = mitraList.find((m) => m.id === tokoId);
  const selectedTagihan = tagihanList.find((t) => t.tokoId === tokoId);
  const tagihanTerbukaSaatIni = selectedTagihan ? selectedTagihan.tagihanTerbuka : 0;

  const numNominal = parseRupiah(nominalBayar) || 0;
  const sisaTagihanSetelahBayar = Math.max(0, tagihanTerbukaSaatIni - numNominal);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selectedToko) {
      setErrorMsg('Pilih toko mitra!');
      return;
    }

    if (numNominal <= 0) {
      setErrorMsg('Nominal pembayaran harus lebih besar dari Rp 0!');
      return;
    }

    setSubmitting(true);
    try {
      await executePembayaran({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        nominalBayar: numNominal,
        tanggalWib,
        catatan: catatan.trim() || undefined,
      });

      setSuccessMsg(
        `Pembayaran ${formatRupiah(numNominal)} dari ${selectedToko.namaToko} berhasil dicatat!`
      );

      setTimeout(() => {
        router.push('/');
      }, 1500);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Gagal memproses pembayaran.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12 text-gray-400">Memuat formulir pembayaran...</div>;
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
          <Wallet className="w-4 h-4" />
          <span>Kas Masuk Toko</span>
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Catat Pembayaran Mitra</h1>
        <p className="text-xs text-gray-500">
          Catat setoran uang tunai atau transfer dari toko. Saldo tagihan terbuka toko akan berkurang.
        </p>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-2xl text-sm flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-red-50 text-red-800 border border-red-200 rounded-2xl text-sm flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {mitraList.length === 0 ? (
        <Card className="text-center py-10">
          <Store className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-800">Belum Ada Mitra</h3>
          <Button size="sm" onClick={() => router.push('/mitra')}>
            Buka Halaman Mitra
          </Button>
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 1. PILIH TOKO */}
          <Card className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Pilih Toko yang Membayar
              </label>
              <select
                value={tokoId}
                onChange={(e) => handleTokoChange(e.target.value)}
                className="w-full px-3.5 py-3 bg-white border border-gray-300 rounded-xl text-base font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              >
                {mitraList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.namaToko} {m.alamat ? `(${m.alamat})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Display Tagihan Terbuka */}
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between">
              <div>
                <p className="text-xs text-amber-800 font-medium">Tagihan Terbuka Toko Ini:</p>
                <p className="text-xl font-bold text-amber-900 mt-0.5">
                  {formatRupiah(tagihanTerbukaSaatIni)}
                </p>
              </div>
              {tagihanTerbukaSaatIni > 0 && (
                <button
                  type="button"
                  onClick={() => setNominalBayar(String(tagihanTerbukaSaatIni))}
                  className="px-3 py-1.5 bg-white border border-amber-300 text-amber-800 rounded-xl text-xs font-bold shadow-xs hover:bg-amber-100/50"
                >
                  Bayar Lunas
                </button>
              )}
            </div>
          </Card>

          {/* 2. NOMINAL BAYAR */}
          <Card className="space-y-4">
            <Input
              label="Nominal Uang Diterima (Rp)"
              type="number"
              required
              min={1}
              placeholder="Contoh: 150000"
              value={nominalBayar}
              onChange={(e) => setNominalBayar(e.target.value)}
              className="text-xl font-extrabold text-emerald-700"
            />

            {/* Quick buttons */}
            <div className="flex flex-wrap gap-2 pt-1">
              {[50000, 100000, 200000, 500000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setNominalBayar(String(val))}
                  className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition-colors"
                >
                  +{formatRupiah(val)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <Input
                label="Tanggal Pembayaran"
                type="date"
                required
                value={tanggalWib}
                onChange={(e) => setTanggalWib(e.target.value)}
              />

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                  Metode / Catatan
                </label>
                <select
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                >
                  <option value="Tunai Langsung di Toko">Tunai Langsung di Toko</option>
                  <option value="Transfer Bank BCA">Transfer Bank BCA</option>
                  <option value="Transfer Bank Mandiri / Lainnya">Transfer Bank Lain</option>
                  <option value="QRIS / Dompet Digital">QRIS / Dompet Digital</option>
                </select>
              </div>
            </div>

            {/* Ringkasan Sisa Tagihan */}
            <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
              <span className="text-gray-500">Sisa Tagihan Setelah Dibayar:</span>
              <span className="font-bold text-gray-800 text-sm">
                {formatRupiah(sisaTagihanSetelahBayar)}
              </span>
            </div>
          </Card>

          <Button
            type="submit"
            size="lg"
            loading={submitting}
            className="w-full text-base font-bold py-4 shadow-md flex items-center justify-center gap-2"
          >
            <span>Simpan Pembayaran Toko</span>
            <ArrowRight className="w-5 h-5" />
          </Button>
        </form>
      )}
    </div>
  );
}

export default function PembayaranPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-gray-400">Memuat formulir pembayaran...</div>}>
      <PembayaranForm />
    </Suspense>
  );
}
