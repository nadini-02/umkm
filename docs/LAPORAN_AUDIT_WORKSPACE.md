# Laporan Audit Menyeluruh Workspace & Rencana Aksi Perbaikan

**Proyek:** UMKM Snack Warisan Mandeh  
**Tanggal Audit:** 25 November 2026  
**Branch:** `rekonsiliasi`  
**Standar Pemeriksaan:** Superpowers (Kualitas, Arsitektur, Keamanan) & Antislop (Kebersihan Kode, Efisiensi, Konsistensi UI)

---

## Ringkasan Eksekutif

| Aspek | Status Saat Ini |
|---|---|
| **Unit Test (`npm test`)** | **14 / 14 lulus** (`tsx --test test/business-logic.test.ts`) |
| **Production Build (`npm run build`)** | **16 / 16 rute Next.js terkompilasi bersih** |
| **ESLint (`npm run lint`)** | **97 masalah** (43 error, 54 warning) termasuk folder `.agents/` |
| **Kebersihan Git & `.env`** | Working tree bersih, tidak ada *conflict marker*, `.env*` tidak terlacak Git |
| **Keamanan & Aturan Firestore** | Pola *all-reads-before-writes* terpenuhi, `kejadian` *append-only* |

Secara keseluruhan, alur bisnis inti (*Core Ledger*, transaksi atomik `runTransaction`, `firestore.rules`, serta *unit test* 14/14) sudah solid. Namun, audit menemukan **bug edge-case transaksi**, **error ESLint/React Hooks**, **eksposur variabel `NEXT_PUBLIC_OWNER_PASSWORD`**, **pelanggaran Antislop R-02 (em-dash)**, serta **komponen halaman monolitik (>600 sampai 1.054 baris)**.

---

## 1. Temuan Kritis / Wajib Diperbaiki

### 1.1 Edge-Case & Potensi Inkonsistensi Data Transaksi
1. **Ketidaksinkronan `tagihanTerbuka` negatif vs `reconciliationService` saat Overpayment:**
   - [`src/lib/services/transactionEngine.ts` (L941 & L953)](../src/lib/services/transactionEngine.ts#L941): `executePembayaran` menghitung `tagihanTerbuka: curSeharusnya - newDiterima`, yang dapat bernilai **negatif** jika toko membayar melebihi tagihan atau membayar di muka sebelum `hitung_ulang`.
   - [`src/lib/services/reconciliationService.ts` (L133)](../src/lib/services/reconciliationService.ts#L133): `verifyDataIntegrity` menjepit nilai dengan `Math.max(0, calc.seharusnya - calc.diterima)`. Akibatnya, jika terjadi *overpayment*, `verifyDataIntegrity` akan memicu *false-positive discrepancy* di halaman `/laporan`.
2. **Stale Read / Lost Update pada `executeTitip` jika `batchId` Duplikat:**
   - [`src/lib/services/transactionEngine.ts` (L322-L370)](../src/lib/services/transactionEngine.ts#L322-L370): Jika parameter `items` berisi dua baris dengan `batchId` yang sama, validasi stok (L322-L332) mengecek masing-masing baris secara terpisah terhadap stok awal, dan loop penulisan (L335-L370) menimpa `txn.update(gRef, ...)` menggunakan snapshot `gDoc` awal yang sama.
3. **Stale Read pada `executeTarikGanti` jika `batchLamaId === batchBaruId`:**
   - [`src/lib/services/transactionEngine.ts` (L794-L862)](../src/lib/services/transactionEngine.ts#L794-L862): Jika batch lama dan pengganti sama, `tokoLamaRef === tokoBaruRef` (dan `gudangLamaRef === gudangBaruRef`), sehingga update kedua menimpa update pertama menggunakan nilai snapshot sebelum transaksi.
4. **Potensi Tabrakan ID Dokumen (`Date.now()` tanpa suffix unik):**
   - [`src/lib/services/transactionEngine.ts` (L45, L199, L979-L980)](../src/lib/services/transactionEngine.ts#L45): Seluruh ID event dan pengeluaran (`EVT-PROD-${Date.now()}`, `EVT-TITIP-${Date.now()}`, `EXP-${Date.now()}`) hanya mengandalkan `Date.now()`. Dua eksekusi dalam milidetik yang sama akan menimpa dokumen sebelumnya.

### 1.2 Keamanan & Konfigurasi
5. **Eksposur Variabel `NEXT_PUBLIC_OWNER_PASSWORD` & Hardcoded Password Fallback:**
   - [`src/lib/firebase/auth-context.tsx` (L185-L186)](../src/lib/firebase/auth-context.tsx#L185-L186): Menggunakan `process.env.NEXT_PUBLIC_OWNER_PASSWORD || 'password123'`. Prefiks `NEXT_PUBLIC_` membungkus nilai ke *bundle JavaScript publik* sisi klien. Selain itu, email owner `"admin123@gmail.com"` di-hardcode di [`firestore.rules` (L7)](../firestore.rules#L7).

### 1.3 Error ESLint (`react-hooks` & `jsx-no-comment-textnodes`)
6. **`react-hooks/set-state-in-effect` (14 error di seluruh aplikasi):**
   - [`src/components/layout/AppShell.tsx` (L65)](../src/components/layout/AppShell.tsx#L65): `setMounted(true)` dipanggil langsung secara sinkron di dalam `useEffect`.
   - Halaman data memanggil `loadData()` (yang memanggil `setLoading(true)` secara sinkron) langsung di `useEffect`:
     - [`src/app/batch/page.tsx` (L62)](../src/app/batch/page.tsx#L62)
     - [`src/app/hitung-ulang/page.tsx` (L78 & L89)](../src/app/hitung-ulang/page.tsx#L78)
     - [`src/app/katalog/page.tsx` (L57)](../src/app/katalog/page.tsx#L57)
     - [`src/app/laporan/page.tsx` (L95)](../src/app/laporan/page.tsx#L95)
     - [`src/app/mitra/page.tsx` (L52)](../src/app/mitra/page.tsx#L52)
     - [`src/app/page.tsx` (L81)](../src/app/page.tsx#L81)
     - [`src/app/pembayaran/page.tsx` (L63)](../src/app/pembayaran/page.tsx#L63)
     - [`src/app/pengeluaran/page.tsx` (L138)](../src/app/pengeluaran/page.tsx#L138)
     - [`src/app/riwayat/page.tsx` (L71)](../src/app/riwayat/page.tsx#L71)
     - [`src/app/tarik-ganti/page.tsx` (L87, L104, L118)](../src/app/tarik-ganti/page.tsx#L87)
     - [`src/app/titip/page.tsx` (L134)](../src/app/titip/page.tsx#L134)
7. **Komentar JSX tidak valid (`react/jsx-no-comment-textnodes`):**
   - [`src/app/riwayat/page.tsx` (L664)](../src/app/riwayat/page.tsx#L664): `// Metadata Dokumen Transaksi` ditulis langsung sebagai teks JSX tanpa kurung kurawal.
8. **Tipe Data `any` Tidak Aman (`@typescript-eslint/no-explicit-any`):**
   - [`src/app/riwayat/page.tsx` (L447)](../src/app/riwayat/page.tsx#L447): `e.target.value as any`.
   - [`src/lib/utils/firestore.ts` (L5 & L10)](../src/lib/utils/firestore.ts#L5): `Record<string, any>` dan `const clean: any = {}`.
   - [`test/business-logic.test.ts` (L258-L1097)](../test/business-logic.test.ts#L258): 11 penggunaan `any` pada mock `globalThis` dan helper test.

---

## 2. Peringatan / Perlu Refactor (Superpowers + Antislop)

1. **Pelanggaran Antislop R-02 (Penggunaan Karakter Em-Dash `—`):**
   - [`src/app/tarik-ganti/page.tsx` (L330, L416, L545)](../src/app/tarik-ganti/page.tsx#L330): Menggunakan karakter `—` di label `<option>`. Harus diganti dengan `-` atau tanda baca standar.
2. **Duplikasi Logika LocalStorage vs Firestore di `transactionEngine.ts` (1.023 baris):**
   - Setiap fungsi `executeProduksi`, `executeTitip`, `executeHitungUlang`, `executeTarikGanti`, `executePembayaran`, dan `executePengeluaran` menduplikasi logika bisnis 2 kali (blok `if (isMockFirebase)` dan blok `runTransaction`).
3. **Komponen Halaman Terlalu Gemuk (Monolithic Pages):**
   - [`src/app/titip/page.tsx`](../src/app/titip/page.tsx) (1.054 baris)
   - [`src/app/laporan/page.tsx`](../src/app/laporan/page.tsx) (903 baris)
   - [`src/app/riwayat/page.tsx`](../src/app/riwayat/page.tsx) (693 baris)
   - [`src/app/pengeluaran/page.tsx`](../src/app/pengeluaran/page.tsx) (675 baris)
   - [`src/app/mitra/[id]/page.tsx`](../src/app/mitra/%5Bid%5D/page.tsx) (663 baris)
   - [`src/app/tarik-ganti/page.tsx`](../src/app/tarik-ganti/page.tsx) (654 baris)
   - [`src/app/page.tsx`](../src/app/page.tsx) (599 baris)
4. **Navigasi Hard-Reload di Client Component:**
   - [`src/app/batch/page.tsx` (L247)](../src/app/batch/page.tsx#L247): Menggunakan `window.location.href = '/katalog'` alih-alih `useRouter().push('/katalog')` atau `<Link>`.
5. **Konfigurasi ESLint Memindai Folder `.agents/`:**
   - [`eslint.config.mjs` (L9-L15)](../eslint.config.mjs#L9-L15): Belum memasukkan `.agents/**` ke `globalIgnores`, sehingga `npm run lint` memunculkan 21 error/warning dari skrip internal skill.

---

## 3. Pembersihan Minor (Dead Code, Unused Imports, `prefer-const`)

1. **`prefer-const` Errors (7 lokasi):**
   - [`src/lib/firebase/config.ts` (L44)](../src/lib/firebase/config.ts#L44): `let auth` menjadi `const auth`.
   - [`src/lib/services/transactionEngine.ts` (L279, L497, L519, L735, L759, L906)](../src/lib/services/transactionEngine.ts#L279).
2. **Variabel & Impor Tidak Terpakai (*Dead Code*):**
   - [`src/lib/services/storageService.ts` (L7, L8, L12)](../src/lib/services/storageService.ts#L7): `updateDoc`, `deleteDoc`, `runTransaction`.
   - [`src/app/pengeluaran/page.tsx` (L147)](../src/app/pengeluaran/page.tsx#L147): `handleSetPresetNominal` tidak pernah dipakai.
   - [`src/app/titip/page.tsx` (L15, L31, L53)](../src/app/titip/page.tsx#L15): `getExpiryStatus`, `Calendar`, `batchList` (state diisi tapi tidak pernah dibaca).
   - [`src/app/batch/page.tsx` (L19)](../src/app/batch/page.tsx#L19): `Calendar`, `CheckCircle`.
   - [`src/app/hitung-ulang/page.tsx` (L14, L20)](../src/app/hitung-ulang/page.tsx#L14): `formatDateIndo`, `Store`.
   - [`src/app/katalog/page.tsx` (L18)](../src/app/katalog/page.tsx#L18): `Layers`.
   - [`src/app/laporan/page.tsx` (L28, L29)](../src/app/laporan/page.tsx#L28): `FileBarChart`, `Calendar`.
   - [`src/app/mitra/[id]/page.tsx` (L34, L35)](../src/app/mitra/%5Bid%5D/page.tsx#L34): `Sparkles`, `ChevronRight`.
   - [`src/app/mitra/page.tsx` (L18)](../src/app/mitra/page.tsx#L18): `FileText`.
   - [`src/app/page.tsx` (L24, L26, L33, L37)](../src/app/page.tsx#L24): `Store`, `ChevronRight`, `Sparkles`, `ExternalLink`.
   - [`src/app/riwayat/page.tsx` (L31, L32, L33, L36)](../src/app/riwayat/page.tsx#L31): `Trash2`, `FileText`, `AlertCircle`, `dayjs`.
   - [`test/business-logic.test.ts` (L4)](../test/business-logic.test.ts#L4): `getDaysUntilExpiry`, `getExpiryStatus`.

---

## 4. Rencana Aksi Bertahap

### Tahap 1: Perbaikan Bug Transaksi Kritis & Keamanan
1. Tambahkan helper `createUniqueId(prefix)` pada `transactionEngine.ts` untuk mencegah kolisi ID berbasis `Date.now()`.
2. Agregasi item duplikat berdasarkan `batchId` pada `executeTitip` sebelum validasi dan penulisan transaksi.
3. Validasi `batchLamaId !== batchBaruId` pada `executeTarikGanti` (atau tangani update stok lokasi yang sama secara aman).
4. Sinkronkan aturan *overpayment* antara `executePembayaran` dan `verifyDataIntegrity`.
5. Hapus penggunaan `NEXT_PUBLIC_OWNER_PASSWORD` dari `auth-context.tsx` agar kredensial tidak masuk ke *client bundle* produksi.

### Tahap 2: Nol Error ESLint, Type Safety & Kebersihan Antislop
1. Tambahkan `.agents/**` ke `globalIgnores` di `eslint.config.mjs`.
2. Ganti karakter em-dash pada `tarik-ganti/page.tsx` dengan `-`.
3. Perbaiki `react-hooks/set-state-in-effect` pada `AppShell.tsx` (`useSyncExternalStore`) dan pola `useEffect` fetch di halaman-halaman.
4. Perbaiki komentar JSX di `riwayat/page.tsx` (L664) dan navigasi `useRouter().push('/katalog')` di `batch/page.tsx` (L247).
5. Hapus seluruh `any` di `firestore.ts`, `riwayat/page.tsx`, dan `test/business-logic.test.ts`, serta bersihkan *unused imports/vars* dan `prefer-const`.

### Tahap 3: Refactoring Modularitas (Opsional)
1. Pecah halaman monolitik (`titip/page.tsx`, `laporan/page.tsx`) menjadi sub-komponen per fitur.
2. Konsolidasikan validasi input dan helper transaksi di `transactionEngine.ts`.

---

## 5. Kriteria Verifikasi Pasca Perbaikan

```powershell
npm run lint; npm test; npm run build
```

Target akhir: **0 ESLint errors/warnings**, **100% unit test lulus** (termasuk test baru untuk *duplicate `batchId`* & *overpayment*), dan **16/16 rute Next.js terkompilasi bersih**.
