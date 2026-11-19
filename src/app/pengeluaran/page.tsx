'use client';

import React, { useState, useEffect } from 'react';
import { getPengeluaranList } from '@/lib/services/storageService';
import { executePengeluaran } from '@/lib/services/transactionEngine';
import { Pengeluaran } from '@/types';
import { formatRupiah, parseRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Receipt, Plus, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function PengeluaranPage() {
  const [pengeluaranList, setPengeluaranList] = useState<Pengeluaran[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [nominal, setNominal] = useState('');
  const [kategori, setKategori] = useState('Bahan Baku');
  const [kategoriCustom, setKategoriCustom] = useState('');
  const [tanggalWib, setTanggalWib] = useState(getWibDate().format('YYYY-MM-DD'));
  const [catatan, setCatatan] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const list = await getPengeluaranList();
      setPengeluaranList(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSavePengeluaran = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const numNominal = parseRupiah(nominal);
    if (numNominal <= 0) {
      setErrorMsg('Nominal pengeluaran harus lebih besar dari Rp 0!');
      return;
    }

    const finalKategori = kategori === 'Lainnya' && kategoriCustom.trim() ? kategoriCustom.trim() : kategori;

    setSubmitting(true);
    try {
      await executePengeluaran({
        nominal: numNominal,
        kategori: finalKategori,
        tanggalWib,
        catatan: catatan.trim() || undefined,
      });

      setSuccessMsg(`Pengeluaran ${formatRupiah(numNominal)} berhasil dicatat!`);
      setIsModalOpen(false);
      setNominal('');
      setCatatan('');
      setKategoriCustom('');
      await loadData();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Gagal mencatat pengeluaran.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const totalPengeluaran = pengeluaranList.reduce((acc, curr) => acc + curr.nominal, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Catat Pengeluaran Operasional</h1>
          <p className="text-xs sm:text-sm text-gray-500">
            Catat biaya bahan baku, kemasan, transportasi, dan kebutuhan produksi lainnya.
          </p>
        </div>
        <Button
          onClick={() => {
            setErrorMsg(null);
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Pengeluaran</span>
        </Button>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-2xl text-sm flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {/* Card Ringkasan Total */}
      <Card className="bg-gradient-to-r from-gray-900 to-gray-800 text-white p-6">
        <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Total Pengeluaran Tercatat</p>
        <p className="text-2xl sm:text-3xl font-extrabold mt-1 text-white">{formatRupiah(totalPengeluaran)}</p>
      </Card>

      {/* Daftar Pengeluaran */}
      {loading ? (
        <div className="text-center py-12 text-gray-400">Memuat catatan pengeluaran...</div>
      ) : pengeluaranList.length === 0 ? (
        <Card className="text-center py-12">
          <Receipt className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-800">Belum Ada Pengeluaran</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
            Catat struk belanja bahan baku, bensin, atau plastik kemasan agar arus kas tercatat rapi.
          </p>
          <Button size="sm" onClick={() => setIsModalOpen(true)}>
            Catat Pengeluaran Pertama
          </Button>
        </Card>
      ) : (
        <Card className="divide-y divide-gray-100 p-0 overflow-hidden">
          {pengeluaranList.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-gray-50/70 transition-colors"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-gray-900 text-sm">{item.kategori}</span>
                  <span className="text-gray-400">•</span>
                  <span className="text-xs text-gray-500">{formatDateIndo(item.tanggalWib)}</span>
                </div>
                {item.catatan && <p className="text-xs text-gray-500 mt-1">{item.catatan}</p>}
              </div>
              <div className="text-base font-bold text-red-600 self-end sm:self-auto">
                -{formatRupiah(item.nominal)}
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* MODAL CATAT PENGELUARAN */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Catat Pengeluaran Baru"
      >
        <form onSubmit={handleSavePengeluaran} className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <Input
            label="Nominal Pengeluaran (Rp)"
            type="number"
            required
            min={1}
            placeholder="Contoh: 75000"
            value={nominal}
            onChange={(e) => setNominal(e.target.value)}
            className="text-lg font-bold text-gray-900"
          />

          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
              Kategori Pengeluaran
            </label>
            <select
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              <option value="Bahan Baku (Tepung, Bawang, Kacang, Bumbu)">Bahan Baku (Tepung, Bawang, Kacang)</option>
              <option value="Minyak Goreng & Gas">Minyak Goreng & Gas</option>
              <option value="Kemasan (Plastik, Box, Toples, Sablon)">Kemasan & Plastik</option>
              <option value="Ongkos Kirim & Bensin">Transportasi & Bensin</option>
              <option value="Peralatan Produksi">Peralatan Produksi</option>
              <option value="Lainnya">Lainnya (Ketik Manual)</option>
            </select>
          </div>

          {kategori === 'Lainnya' && (
            <Input
              label="Tulis Nama Kategori"
              required
              placeholder="Contoh: Iuran Listrik atau Konsumsi"
              value={kategoriCustom}
              onChange={(e) => setKategoriCustom(e.target.value)}
            />
          )}

          <Input
            label="Tanggal Pengeluaran"
            type="date"
            required
            value={tanggalWib}
            onChange={(e) => setTanggalWib(e.target.value)}
          />

          <Input
            label="Catatan Detail (Opsional)"
            placeholder="Contoh: Beli minyak kemasan 5 liter di grosir"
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
              Simpan Pengeluaran
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
