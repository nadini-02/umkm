# Rencana Pembagian Kerja, Pemetaan Fase, & Urutan Pengerjaan (2 Developer)

| Parameter             | Keterangan                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Proyek**            | Aplikasi Pencatatan UMKM Snack Warisan Mandeh (Versi 1)                                                       |
| **Target Waktu**      | 3 Hari Kerja                                                                                                  |
| **Model Tim**         | 2 Fullstack Developers (Developer A & Developer B)                                                            |
| **Tech Stack**        | Next.js 16 (App Router, TypeScript), Tailwind CSS, Firebase Client SDK (Auth & Cloud Firestore), Lucide React |
| **Status Dokumen**    | Resmi Disetujui (Approved)                                                                                    |
| **Tanggal Pembaruan** | 19 November 2026                                                                                              |

---

## 1. Ringkasan Eksekutif & Strategi Kolaborasi

Dokumen ini mengatur strategi orkestrasi teknis untuk **2 Developer** agar dapat mengeksekusi 6 fase implementasi secara paralel tanpa terjadi saling memblokir (_zero-blocking_) dan tanpa konflik penggabungan kode (_zero-merge conflict_).

Aplikasi dibagi secara tegas berdasarkan dua domain arsitektur:

1. **Domain Back-Office & Core Ledger (Developer A):** Bertanggung jawab atas integritas transaksi atomik Firestore, master data produk/batch/mitra, modul keuangan pengeluaran, kalkulasi laporan stabil snapshot, dan deployment security rules.
2. **Domain Operasional Lapangan & Mobile UX (Developer B):** Bertanggung jawab atas antarmuka cepat ramah jempol di layar HP (~360px), alur form lapangan (titip, hitung ulang sisa, tarik ganti, pembayaran kasir), dashboard beranda, dan audit trail log kejadian.

---

## 2. Matriks Pembagian Peran & Tanggung Jawab

| Komponen                | Developer A (Lead Backend & Ledger)                                                                                                                                                                                                     | Developer B (Mobile UX & Operasional)                                                                                                                                                                                                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fokus Peran**         | Back-Office Admin (Laptop), Core Transaction Engine, Keuangan, Laporan Finansial, Security Rules                                                                                                                                        | Operasional Lapangan (Mobile-first ~360px), Form Cepat Lapangan, Dashboard Beranda, Audit Trail                                                                                                                                                                                                                                        |
| **Fase yang Dimiliki**  | **Fase 2:** Master Data & Batch<br>**Fase 3:** Core Transaction Engine<br>**Fase 5:** Keuangan & Laporan                                                                                                                                | **Fase 4:** Alur Lapangan HP<br>**Fase 6:** Dashboard, Riwayat & Polish UI                                                                                                                                                                                                                                                             |
| **Halaman UI (Routes)** | • `/katalog` (Katalog Produk & Kemasan)<br>• `/batch` (Input Produksi & Generator Batch)<br>• `/mitra` (Daftar Toko Mitra & Model Bayar)<br>• `/pengeluaran` (Catat Biaya Operasional)<br>• `/laporan` (Laporan Harian/Bulanan/Tahunan) | • `/titip` (Form Penitipan Lapangan)<br>• `/hitung-ulang` (Rekonsiliasi Sesuai Laku)<br>• `/tarik-ganti` (Penukaran Barang Kadaluarsa)<br>• `/pembayaran` (Form Terima Kas/Transfer Toko)<br>• `/mitra/[id]` (Detail Toko & Stok Titipan)<br>• `/riwayat` (Audit Trail Semua Kejadian)<br>• `/` (Dashboard Beranda & Alert Kadaluarsa) |
| **Service & Engine**    | • `src/lib/services/transactionEngine.ts`<br>• `src/lib/services/batchGenerator.ts`<br>• `src/lib/services/reportService.ts`<br>• `firestore.rules`                                                                                     | • `src/components/layout/BottomNav.tsx`<br>• Consumer service & form handlers lapangan<br>• Uji ergonomi layar HP 360px                                                                                                                                                                                                                |
| **Branch Git**          | `feat/dev-a-admin-ledger`                                                                                                                                                                                                               | `feat/dev-b-mobile-field`                                                                                                                                                                                                                                                                                                              |

---

## 3. Diagram Alur & Ketergantungan (Dependency Graph)

```mermaid
graph TD
    subgraph Shared_Baseline["Prasyarat Bersama (Terkunci)"]
        F1["Fase 1: Setup Proyek, Types & Firebase Config"]
    end

    subgraph DevA["Developer A: Core Ledger & Back-Office"]
        F2["Fase 2: Master Data (Katalog, Kemasan, Batch)"]
        F3["Fase 3: Core Transaction Engine (Firestore Transactions)"]
        F5["Fase 5: Keuangan & Laporan Stabil (WIB)"]
    end

    subgraph DevB["Developer B: Operasional Lapangan HP & Mobile UX"]
        F4A["Fase 4A: Form Titip & Form Pembayaran (HP)"]
        F4B["Fase 4B: Hitung Ulang & Tarik Ganti (HP)"]
        F6["Fase 6: Riwayat Kejadian, Polish UI & Test HP"]
    end

    F1 --> F2
    F1 --> F3
    F1 --> F4A
    F2 --> F4B
    F3 --> F4B
    F3 --> F5
    F4A --> F6
    F4B --> F6
    F5 --> F6
```

---

## 4. Jadwal & Rincian Task Harian (Day 1 - Day 3)

### HARI 1: Fondasi, Master Data & Form Lapangan Dasar

#### Developer A (Lead Backend & Master Data)

- **Task A1.1 (Fase 1 - Baseline):**
  - Pastikan `.env.local` terhubung ke Firebase Cloud aktif.
  - Verifikasi file `firestore.rules` dan deploy ke Firebase Console.
  - _File terkait:_ `.env.local`, `firestore.rules`
- **Task A1.2 (Fase 2 - Master Katalog & Varian):**
  - Membangun halaman katalog produk dan varian kemasan (`/katalog`).
  - Fitur tambah/edit produk, jenis kemasan, isi gram/pcs, dan harga standar bawaan.
  - _File terkait:_ `src/app/katalog/page.tsx`
- **Task A1.3 (Fase 2 - Master Toko Mitra):**
  - Membangun halaman daftar mitra toko (`/mitra`).
  - Fitur simpan toko, kontak WhatsApp, alamat, dan model bayar bawaan (`bayar_di_awal` / `sesuai_laku`).
  - _File terkait:_ `src/app/mitra/page.tsx`
- **Task A1.4 (Fase 2 & 3 - Batch Produksi & Engine):**
  - Mengembangkan generator otomatis `BATCH-YYYYMMDD-XXX` di `batchGenerator.ts`.
  - Halaman input hasil produksi (`/batch`) yang memanggil `executeProduksi`.
  - Mengisi stok saldo gudang secara atomik.
  - _File terkait:_ `src/app/batch/page.tsx`, `src/lib/services/batchGenerator.ts`

#### Developer B (Mobile UX & Operasional Lapangan)

- **Task B1.1 (Fase 4 - Navigasi Mobile Bawah):**
  - Membangun komponen navigasi jempol `BottomNav.tsx` dengan shortcut cepat ke Titip, Hitung, Bayar, dan Menu.
  - _File terkait:_ `src/components/layout/BottomNav.tsx`
- **Task B1.2 (Fase 4 - Form Penitipan Barang Lapangan):**
  - Membangun halaman form titip barang (`/titip`) dioptimalkan untuk layar HP 360px.
  - Pilihan toko mitra (load model bayar bawaan), pilihan batch gudang yang tersedia, input jumlah titip, harga snapshot.
  - Integrasi input pembayaran di muka untuk model bayar di awal.
  - _File terkait:_ `src/app/titip/page.tsx`
- **Task B1.3 (Fase 4 - Form Pembayaran Kasir):**
  - Membangun halaman pembayaran uang dari toko (`/pembayaran`).
  - Menampilkan tagihan terbuka per toko dan tombol cepat nominal tunai/transfer.
  - Memanggil `executePembayaran`.
  - _File terkait:_ `src/app/pembayaran/page.tsx`

---

### HARI 2: Engine Rekonsiliasi, Alur Lapangan Kompleks & Keuangan

#### Developer A (Core Transaction Engine & Keuangan)

- **Task A2.1 (Fase 3 - Engine Hitung Ulang & Tarik Ganti):**
  - Mematangkan transaksi atomik `executeHitungUlang` (kalkulasi hak tagih dari jumlah laku, pemisahan sisa kembali ke gudang vs dibuang).
  - Mematangkan transaksi atomik `executeTarikGanti` (penukaran barang kadaluarsa tanpa biaya/tagihan baru).
  - _File terkait:_ `src/lib/services/transactionEngine.ts`
- **Task A2.2 (Fase 5 - Modul Pengeluaran Biaya):**
  - Membangun halaman pencatatan pengeluaran operasional (`/pengeluaran`).
  - Kategori: bahan baku, kemasan, bensin/transportasi, minyak goreng, dan custom.
  - Memanggil `executePengeluaran` dan mencatat log kejadian pengeluaran.
  - _File terkait:_ `src/app/pengeluaran/page.tsx`
- **Task A2.3 (Fase 5 - Engine Service Laporan):**
  - Membangun `reportService.ts` dengan filter WIB harian, bulanan, tahunan.
  - Kalkulasi arus kas masuk bersih, rekonsiliasi piutang, dan metrik barang terbuang (_waste_).
  - _File terkait:_ `src/lib/services/reportService.ts`

#### Developer B (Rekonsiliasi Sesuai Laku & Detail Mitra)

- **Task B2.1 (Fase 4 - Form Rekonsiliasi Hitung Ulang):**
  - Membangun halaman `/hitung-ulang` khusus model bayar sesuai laku.
  - Tampilkan batch yang ada di toko, input jumlah laku, input jumlah sisa, pilihan aksi sisa (gudang atau dibuang).
  - Tampilkan hak tagih instan: `Jumlah Laku × Harga Snapshot`.
  - _File terkait:_ `src/app/hitung-ulang/page.tsx`
- **Task B2.2 (Fase 4 - Form Tarik & Ganti Barang):**
  - Membangun halaman penukaran barang kadaluarsa (`/tarik-ganti`).
  - Pilih batch lama di toko yang ditarik -> pilih batch baru pengganti di gudang.
  - _File terkait:_ `src/app/tarik-ganti/page.tsx`
- **Task B2.3 (Fase 4 - Halaman Detail Mitra):**
  - Membangun halaman detail toko (`/mitra/[id]`).
  - Menampilkan stok snack yang sedang dititip di toko tersebut per batch, saldo tagihan terbuka, kontak, dan riwayat transaksi toko.
  - _File terkait:_ `src/app/mitra/[id]/page.tsx`

---

### HARI 3: Laporan Finansial, Dashboard, Audit Log & Finalisasi

#### Developer A (Laporan Finansial & Keamanan Cloud)

- **Task A3.1 (Fase 5 - Halaman Laporan Komprehensif):**
  - Membangun antarmuka laporan stabil di laptop (`/laporan`).
  - Tab filter harian/bulanan/tahunan (WIB).
  - Visualisasi arus kas bersih, rincian pengeluaran per kategori, rekonsiliasi hak tagih vs kas diterima, dan daftar barang terbuang (kerugian).
  - _File terkait:_ `src/app/laporan/page.tsx`
- **Task A3.2 (Fase 5 - Verifikasi Indeks & Rules Firestore):**
  - Memastikan seluruh query `storageService.ts` tidak memerlukan composite index tambahan.
  - Pengujian keamanan read/write tanpa sesi autentikasi.
  - _File terkait:_ `firestore.rules`, `src/lib/services/storageService.ts`

#### Developer B (Dashboard, Audit Log & UI Polish)

- **Task B3.1 (Fase 6 - Dashboard Beranda Ringkas):**
  - Membangun halaman utama (`/`) untuk laptop dan HP.
  - Kartu total piutang seluruh toko, posisi stok gudang vs toko, arus kas bulan ini.
  - Kartu peringatan kadaluarsa (&le; 14 hari) dan tombol pintas aksi lapangan.
  - _File terkait:_ `src/app/page.tsx`
- **Task B3.2 (Fase 6 - Audit Log Riwayat Kejadian):**
  - Membangun halaman riwayat audit (`/riwayat`).
  - Filter berdasarkan jenis transaksi (produksi, titip, hitung, bayar, pengeluaran), filter toko, dan tanggal WIB.
  - _File terkait:_ `src/app/riwayat/page.tsx`
- **Task B3.3 (Fase 6 - Uji Ergonomi Mobile HP):**
  - Menguji form di layar 360px (Chrome DevTools Mobile Mode): ukuran tombol minimal 44px (_thumb-friendly_), tidak ada elemen meluap (_no horizontal scroll_).

#### Sesi Bersama (Dev A & Dev B - Hari 3 Sore)

- **Task S3.1:** Pengujian menyeluruh terhadap 6 Kriteria Penerimaan Utama PRD Bagian 10.
- **Task S3.2:** Eksekusi automated test suite (`npm test`) dan build produksi (`npm run build`).
- **Task S3.3:** Uji coba lintas perangkat (Dev A mengakses via Laptop, Dev B mengakses via HP di jaringan lokal atau cloud deployment).

---

## 5. Struktur File & Pembagian Kepemilikan (Zero Merge Conflict)

```
warisan-mandeh/
├── src/
│   ├── app/
│   │   ├── (auth)/login/page.tsx          -> [SHARED / Baseline]
│   │   ├── katalog/page.tsx               -> [DEV A EKSKLUSIF]
│   │   ├── batch/page.tsx                 -> [DEV A EKSKLUSIF]
│   │   ├── mitra/page.tsx                 -> [DEV A EKSKLUSIF]
│   │   ├── mitra/[id]/page.tsx            -> [DEV B EKSKLUSIF]
│   │   ├── titip/page.tsx                 -> [DEV B EKSKLUSIF]
│   │   ├── hitung-ulang/page.tsx          -> [DEV B EKSKLUSIF]
│   │   ├── tarik-ganti/page.tsx           -> [DEV B EKSKLUSIF]
│   │   ├── pembayaran/page.tsx            -> [DEV B EKSKLUSIF]
│   │   ├── pengeluaran/page.tsx           -> [DEV A EKSKLUSIF]
│   │   ├── laporan/page.tsx               -> [DEV A EKSKLUSIF]
│   │   ├── riwayat/page.tsx               -> [DEV B EKSKLUSIF]
│   │   └── page.tsx (Dashboard)           -> [DEV B EKSKLUSIF]
│   ├── components/
│   │   ├── layout/
│   │   │   ├── BottomNav.tsx              -> [DEV B EKSKLUSIF]
│   │   │   ├── Sidebar.tsx                -> [SHARED / Baseline]
│   │   │   └── AppShell.tsx               -> [SHARED / Baseline]
│   │   └── ui/*                           -> [SHARED UI Primitives]
│   ├── lib/
│   │   ├── services/
│   │   │   ├── batchGenerator.ts          -> [DEV A EKSKLUSIF]
│   │   │   ├── reportService.ts           -> [DEV A EKSKLUSIF]
│   │   │   └── transactionEngine.ts       -> [DEV A Lead, DEV B Consumer]
│   │   └── utils/*                        -> [SHARED / Baseline]
│   └── types/index.ts                     -> [FROZEN CONTRACT]
```

---

## 6. Kesiapan Firebase Cloud Aktif & Protokol Lingkungan

> [!IMPORTANT]
> **PENTING UNTUK DEVELOPER B:** File `.env.local` tidak diikutsertakan ke dalam repository Git (tercatat di `.gitignore`). Developer B wajib menyalin konfigurasi environment berikut agar tidak terjebak dalam mode Mock LocalStorage.

### Isi File Konfigurasi (.env.local)

```env
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSyAETwKqNDTFkBPu1Fwfkidaihk-xM6yCtA
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=warisan-mandeh.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=warisan-mandeh
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=warisan-mandeh.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=1084779346295
NEXT_PUBLIC_FIREBASE_APP_ID=1:1084779346295:web:2830c396b914bc535b0972
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=G-SD29RZ81GN
NEXT_PUBLIC_OWNER_EMAIL=admin123@gmail.com
```

### Checklist Tindakan Firebase Console (Wajib Dilakukan Sekali):

1. **Authentication Console:** Buka menu _Authentication -> Users_ -> Klik _Add User_ -> Daftarkan email `admin123@gmail.com` beserta password login yang disepakati kedua developer.
2. **Firestore Security Rules:** Buka menu _Firestore Database -> tab Rules_ -> Paste isi file [firestore.rules](file:///d:/FSD/umkm/warisan-mandeh/firestore.rules) -> Klik **Publish**.
3. **Pemisahan Data Testing:**
   - Developer A membuat toko uji coba: _"Toko A (Dev A)"_
   - Developer B membuat toko uji coba: _"Toko B (Dev B)"_
   - Hal ini memastikan pengujian transaksi atomik tidak saling bertabrakan saldo maupun stoknya.

---

## 7. Aturan Git & Branching Strategy

- **Branch Utama:**
  - `main`: Cabang stabil siap rilis (_production_). Dilindungi (_protected_).
  - `dev`: Cabang integrasi bersama harian.
- **Branch Fitur:**
  - Developer A: `git checkout -b feat/dev-a-admin-ledger`
  - Developer B: `git checkout -b feat/dev-b-mobile-field`
- **Protokol Sinkronisasi:**
  - Setiap akhir hari kerja (pukul 17.00 WIB), lakukan commit, push, dan buka Pull Request ke branch `dev`.
  - Sebelum melakukan merge, pastikan perintah `npm test` dan `npm run build` berhasil tanpa error.

---

## 8. Kriteria Penerimaan & Verifikasi Pengujian

Sebelum aplikasi dinyatakan selesai, sistem wajib lulus 100% pada 6 Kriteria Penerimaan Utama PRD:

1. **Stabilitas Harga:** Mengubah harga katalog tidak mengubah total laporan periode lalu (menggunakan harga snapshot).
2. **Kalkulasi Sesuai Laku:** Titip 20 bungkus, 14 laku, 6 sisa -> tagihan terbentuk hanya 14 &times; harga saat titip; 6 sisa tidak ditagih.
3. **Tarik & Ganti:** Penukaran barang kadaluarsa pada model bayar di awal tidak menghasilkan pemasukan atau piutang baru.
4. **Barang Terbuang:** Sisa barang kadaluarsa yang dibuang tercatat pada metrik kerugian barang terbuang (waste), bukan pemasukan.
5. **Pencegahan Stok Negatif:** Transaksi yang membuat stok gudang atau toko bernilai minus otomatis ditolak dan dibatalkan.
6. **Sinkronisasi Atomik:** Saldo stok dan saldo tagihan selalu identik dengan hasil penjumlahan catatan kejadian.
