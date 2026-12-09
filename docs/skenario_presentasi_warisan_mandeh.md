# Skenario Presentasi: Warisan Mandeh

**Deck:** [presentasi_warisan_mandeh.pptx](./presentasi_warisan_mandeh.pptx) (10 slide, catatan pembicara ada di tiap slide)
**Durasi:** sekitar 12 menit presentasi (termasuk 3 menit demo) + 5 menit tanya jawab
**Penyaji:** 2 orang. **Penyaji A** membawakan bagian bisnis dan demo, **Penyaji B** membawakan bagian teknis. Kalau tampil sendiri, abaikan pembagian ini.

---

## Persiapan sebelum tampil (H-30 menit)

| Cek | Cara |
|---|---|
| Aplikasi jalan | `npm run dev`, buka `http://localhost:3000` |
| Akun owner | Login dengan akun owner (`admin123@gmail.com`); kata sandi disimpan penyaji, jangan ditulis di slide |
| Data contoh | Minimal 1 produk dengan harga, 1 batch di gudang berisi ≥ 20 bungkus, 1 toko mitra bermodel **Bayar sesuai laku** |
| Cadangan | Kalau internet tidak stabil, pakai mode demo LocalStorage (data tersimpan di browser) |
| Tab browser | Tab 1: Beranda. Tab 2: DevTools mode HP 360 px (untuk menunjukkan tampilan HP) |
| Test | `npm test` sudah dijalankan: 22 dari 22 lulus (bisa ditunjukkan kalau ditanya) |

---

## Alur per slide

### Slide 1 · Sampul (0:00 – 0:30) · Penyaji A

> "Assalamualaikum, selamat pagi Bapak dan Ibu. Kami tim pengembang **Warisan Mandeh**, aplikasi pencatatan titipan untuk UMKM snack seperti kue bawang dan kacang tojin. Janji aplikasi ini satu kalimat: **setiap rupiah dan setiap bungkus bisa ditelusuri.**"

### Slide 2 · Masalah di buku catatan (0:30 – 1:30) · Penyaji A

> "Sebelum aplikasi ini, owner mencatat semuanya di buku. Keluhan yang paling sering kami dengar: *uangnya hilang ke mana?*"

Tunjuk empat masalah dari atas ke bawah:
1. "Tidak jelas berapa yang **seharusnya** diterima dibanding yang **benar-benar** masuk."
2. "Pernah terjadi laporan berubah sendiri: harga bahan naik di tengah bulan, lalu angka 15 hari pertama ikut berubah."
3. "Cara bayar toko berbeda-beda: ada yang bayar sesuai yang laku, ada yang bayar di awal lalu barang kadaluarsa diganti."
4. "Stok tersebar di banyak toko, dengan tanggal kadaluarsa yang berbeda-beda."

### Slide 3 · Dua cara bayar, satu rumus (1:30 – 2:45) · Penyaji A

> "Ini inti bisnisnya. Ada dua cara bayar toko."

- **Bayar di awal:** "Begitu barang dititip, tagihan langsung terbentuk. Owner mengisi uang yang diterima. Kalau barangnya kadaluarsa, ditarik dan diganti baru, dan itu **tidak** dihitung sebagai pemasukan baru."
- **Bayar sesuai laku:** "Saat titip belum ada tagihan. Tagihan baru terbentuk saat hitung ulang. Contohnya: titip 20, laku 14, sisa 6. Yang ditagih hanya 14. Barang yang tidak laku tidak pernah ditagih."

Tunjuk pita merah di bawah:
> "Apa pun cara bayarnya, aplikasi memakai satu rumus: **nilai seharusnya dikurangi uang diterima sama dengan tagihan terbuka.** Cara bayar dipilih per penitipan, dengan bawaan dari data toko, karena toko yang biasa bayar di awal kadang bisa bayar di akhir."

### Slide 4 · Alur kerja harian (2:45 – 3:45) · Penyaji A

> "Kita ikuti perjalanan satu batch snack."

Telusuri kotak 1 sampai 5: Produksi → Titip → Hitung ulang atau Tarik & ganti → Terima bayar → Laporan.

> "Dan kalau owner salah catat? Tidak ada tombol hapus. Yang ada fitur **Koreksi**: catatan baru yang membalik efek catatan lama. Jadi jejaknya tetap ada."

*Serah ke Penyaji B:* "Menu dan cara kerjanya akan dijelaskan rekan saya."

### Slide 5 · Sebelas menu, dua kelompok (3:45 – 4:30) · Penyaji B

> "Penggunanya hanya satu: owner. Di lapangan ia memegang HP, di rumah memakai laptop. Karena itu aplikasi punya sebelas menu dalam dua kelompok. Lima menu hijau di atas adalah transaksi lapangan: dirancang untuk HP, tombolnya besar, ketikannya sedikit, dan kolom rupiah menampilkan ejaan terbilang supaya salah ketik nol langsung ketahuan. Enam menu merah di bawah untuk data dan pemantauan, nyaman di laptop."

Opsional: "Nama menu disimpan di satu file istilah, jadi menu, judul halaman, dan riwayat selalu memakai kata yang sama."

### Slide 6 · Catatan kejadian + saldo ringkas (4:30 – 5:45) · Penyaji B

Ikuti panah dari kiri ke kanan:
> "Setiap kali owner menyimpan form, mesin transaksi menulis **dua hal sekaligus** dalam satu transaksi atomik. Pertama, **catatan kejadian** yang permanen: ini sumber kebenaran, dan laporan serta riwayat membacanya. Kedua, **saldo ringkas**: stok per lokasi dan tagihan per toko, yang dibaca Beranda supaya cepat."

Tunjuk garis putus-putus:
> "Karena ditulis bersamaan, keduanya tidak pernah berbeda. Untuk membuktikannya, halaman Laporan menjalankan **rekonsiliasi**: saldo dihitung ulang dari seluruh kejadian lalu dicocokkan."

Tunjuk baris "Teknologi" di bawah slide:
> "Semua ini dibangun dengan Next.js 16, React 19, TypeScript, dan Tailwind CSS, dengan data di Cloud Firestore dan Firebase Authentication. Tidak perlu server tambahan, jadi biayanya ringan untuk UMKM."

### Slide 7 · Empat pengaman data (5:45 – 6:45) · Penyaji B

Satu kalimat per kartu:
1. **Harga snapshot:** "Harga disalin ke setiap catatan titip. Kalau harga katalog naik hari ini, laporan bulan lalu tidak ikut berubah. Ini menjawab masalah nomor dua tadi."
2. **Tidak ada hapus:** "Aturan Firestore melarang catatan kejadian diubah atau dihapus. Koreksi pun ditolak kalau barangnya sudah dipakai catatan sesudahnya, dan aplikasi menyebut catatan mana yang menghalangi."
3. **Tolak stok minus:** "Semua saldo dibaca dulu baru ditulis. Kalau pencatatan membuat stok negatif, ditolak dengan pesan jelas."
4. **Hanya akun owner:** "Hanya akun owner yang bisa membaca atau menulis. Sesi berakhir saat browser ditutup atau setelah 10 jam."

### Slide 8 · Bukti kualitas (6:45 – 7:30) · Penyaji B

> "Perintah `npm test` menjalankan 22 test, dan semuanya lulus. Kriteria penerimaan nomor 1 sampai 6 di dokumen kebutuhan diuji otomatis. Dua sisanya, tampilan responsif dan akses tanpa login, kami periksa manual dan dijaga oleh aturan keamanan Firestore."

Bacakan dua contoh dari daftar: kasus harga katalog dan kasus 20 titip 14 laku.

*Serah ke Penyaji A:* "Sekarang kita lihat langsung di aplikasi."

### Demo langsung, setelah slide 8 (7:30 – 10:30) · Penyaji A di laptop, Penyaji B menarasikan

Tidak ada slide khusus demo. Dari slide 8, pindah ke browser; selesai demo, kembali ke PowerPoint di slide 9.

> Tabel di bawah adalah versi singkat 3 menit. Bila waktu demo 8–10 menit, pakai [skenario_demo_warisan_mandeh.md](./skenario_demo_warisan_mandeh.md); total presentasi menjadi sekitar 17–19 menit ditambah tanya jawab.

| Langkah | Aksi di aplikasi | Ucapan |
|---|---|---|
| 1 · Login & Beranda (20 dtk) | Login, tunjukkan kartu tagihan terbuka dan stok hampir kadaluarsa | "Begitu masuk, owner langsung tahu kondisi usaha hari ini." |
| 2 · Titip (40 dtk) | **Titip Barang** → pilih toko sesuai laku → pilih batch → isi 20 → Periksa → Simpan | "Harga terisi dari katalog dan disalin ke catatan ini." |
| 3 · Hitung ulang (40 dtk) | **Hitung Ulang** → toko yang sama → laku 14, sisa 6 → sisa kembali ke gudang | "Tagihan baru terbentuk sekarang: hanya 14 bungkus." |
| 4 · Terima bayar (25 dtk) | **Terima Bayar** → isi sebagian tagihan, tunjukkan teks terbilang | "Tagihan terbuka toko langsung berkurang." |
| 5 · Ubah harga (20 dtk) | **Katalog Produk** → naikkan harga varian yang tadi dititip | "Harga naik, seperti kejadian di buku dulu." |
| 6 · Laporan & Koreksi (35 dtk) | **Laporan** → total tidak berubah; buka **Riwayat** → pada catatan Terima Bayar tadi klik **Batalkan catatan ini** → simpan | "Laporan tetap memakai harga saat titip. Dan salah catat dibatalkan, bukan dihapus: tagihan toko kembali seperti semula." |

> Catatan demo: batalkan catatan **Terima Bayar**, bukan catatan Titip. Titip tadi sudah dipakai Hitung Ulang, jadi pembatalannya akan ditolak (itu perilaku yang benar, dan bisa ditunjukkan kalau ada waktu).

**Kalau demo gagal:** jangan panik, kembali ke slide 6 dan 8 lalu jelaskan dengan slide. Kalau internet putus, pindah ke mode demo LocalStorage.

### Slide 9 · Kesimpulan (10:30 – 11:30) · Penyaji B

> "Sebagai kesimpulan, ada empat hal."

Bacakan empat baris bercentang di kiri:
1. **Masalah owner terjawab:** "Uang, stok, dan tagihan setiap toko kini tercatat dan bisa ditelusuri. Pertanyaan *uangnya ke mana* punya jawaban."
2. **Dua cara bayar, satu rumus:** "Bayar di awal maupun sesuai laku sama-sama menghasilkan tagihan terbuka yang jelas."
3. **Angka tidak berubah diam-diam:** "Harga snapshot, tanpa hapus, transaksi atomik, dan rekonsiliasi menjaga angka tetap benar."
4. **Siap dipakai dan teruji:** "22 dari 22 test lulus, dan kriteria penerimaan 1 sampai 6 diuji otomatis."

Tunjuk kartu merah di kanan:
> "Langkah berikutnya: penjualan di bazar dan banyak pengguna, hitung HPP dan portal tagihan untuk mitra, serta penguatan teknis seperti uji aturan keamanan di Firebase Emulator dan memecah halaman yang masih besar."

### Slide 10 · Terima kasih (11:30 – 11:50) · Penyaji A

> "Kembali ke janji kami di awal: setiap rupiah dan setiap bungkus bisa ditelusuri. Terima kasih, kami buka sesi tanya jawab."

---

## Siapkan jawaban untuk pertanyaan yang mungkin muncul

| Pertanyaan | Jawaban singkat |
|---|---|
| Kenapa tidak boleh menghapus data? | Supaya setiap angka bisa ditelusuri. Kesalahan dibatalkan dengan catatan Koreksi yang membalik efeknya, memakai tanggal catatan asal, jadi laporan periode itu ikut benar. |
| Bagaimana kalau dua catatan disimpan bersamaan? | Firestore menjalankan transaksi atomik: kejadian dan saldo ditulis bersama atau tidak sama sekali, dan transaksi diulang bila datanya berubah di tengah jalan. |
| Bagaimana menjamin saldo tidak melenceng? | Rekonsiliasi di halaman Laporan menghitung ulang saldo dari seluruh kejadian dan menandai bila ada selisih. Ini juga diuji di test kriteria 6. |
| Kenapa pemasukan dihitung dari uang yang diterima, bukan dari tagihan? | Agar owner tahu uang yang benar-benar masuk. Tagihan yang belum dibayar ditampilkan terpisah sebagai piutang (tagihan terbuka). |
| Zona waktunya bagaimana? | Setiap catatan menyimpan kunci hari, bulan, dan tahun dalam WIB, jadi transaksi malam hari tidak masuk ke hari yang salah. |
| Bisa dipakai lebih dari satu orang? | Versi 1 sengaja untuk satu owner. Banyak pengguna dan peran masuk rencana versi 2. |
| Berapa biaya operasionalnya? | Tanpa server tambahan; Firebase dipakai langsung dari browser, sehingga untuk skala UMKM biasanya masih di dalam kuota gratis. |
| Bagaimana kalau internet di toko lemah? | Untuk demo ada mode LocalStorage. Mode offline penuh untuk pemakaian nyata belum ada dan bisa jadi pengembangan berikutnya. |

---

## Pembagian waktu

| Bagian | Slide | Waktu | Penyaji |
|---|---|---|---|
| Pembuka & masalah | 1–2 | 1:30 | A |
| Solusi bisnis | 3–4 | 2:15 | A |
| Menu & teknis | 5–8 | 3:45 | B |
| Demo | (setelah slide 8) | 3:00 | A + B |
| Kesimpulan & penutup | 9–10 | 1:20 | B, A |
| Tanya jawab | – | ±5:00 | Keduanya |
