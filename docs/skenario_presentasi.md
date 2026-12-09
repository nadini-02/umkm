# Skenario Presentasi Proyek: Warisan Mandeh (Durasi: 5 Menit)

**Target Audiens:** Audiens umum / penguji / pembimbing / pemangku kepentingan UMKM  
**Total Durasi Bicara:** 5 menit (300 detik)  
**Pendamping Visual:** [presentasi_proyek.pptx](./presentasi_proyek.pptx) (7 Slide)

---

## Slide 1: Judul Proyek, Tagline, & Identitas Pembuat (0:00 – 0:30 | 30 detik)

> **Tampilan:** Halaman Sampul *WARISAN MANDEH*

"Selamat pagi/siang Bapak, Ibu, dan rekan-rekan sekalian. Perkenalkan, kami dari Tim Pengembang Proyek **Warisan Mandeh**. Pada kesempatan ini, kami akan mempresentasikan **Sistem Informasi Pencatatan dan Konsinyasi UMKM Snack Warisan Mandeh**, sebuah aplikasi web yang dirancang dengan satu prinsip utama: **Stok Akurat, Tagihan Jelas, dan Laporan Siap Audit**."

---

## Slide 2: Latar Belakang & Masalah yang Diselesaikan (0:30 – 1:15 | 45 detik)

> **Tampilan:** 4 Kartu Masalah Utama

"Dalam operasional harian UMKM snack yang menitipkan barang ke banyak toko mitra, pencatatan manual sering memicu empat masalah kritis. Pertama, jumlah stok di gudang dan di toko mitra sering tidak sinkron. Kedua, ketika harga snack di katalog naik, angka laporan penjualan bulan-bulan lalu ikut berubah jika tidak disimpan secara historis. Ketiga, produk yang mendekati tanggal kadaluarsa sulit terpantau tepat waktu. Dan keempat, kesalahan catat di lapangan sering merusak kerapian buku kas."

---

## Slide 3: Solusi & Fitur Utama Aplikasi (1:15 – 2:05 | 50 detik)

> **Tampilan:** 4 Kartu Fitur Unggulan

"Untuk menjawab masalah tersebut, aplikasi Warisan Mandeh menghadirkan empat solusi utama. Pertama, **Distribusi Multi-Batch**, yang memungkinkan admin menitipkan banyak varian snack sekaligus melalui alur form 3 langkah yang ramah HP. Kedua, **Rekap & Tarik Ganti**, untuk menghitung konsinyasi sesuai laku dan menukar barang kadaluarsa 1 banding 1 tanpa menambah piutang baru. Ketiga, **Koreksi Catatan Aman**, untuk membatalkan transaksi yang salah ketik secara otomatis selama stok belum bergerak. Dan keempat, **Laporan Keuangan & Audit Trail**, lengkap dengan rekonsiliasi piutang toko mitra dan cetak PDF."

---

## Slide 4: Arsitektur Sistem & Tech Stack (2:05 – 2:45 | 40 detik)

> **Tampilan:** 4 Lapisan Teknologi

"Dari sisi teknologi, antarmuka aplikasi dibangun menggunakan **Next.js 16**, **React 19**, **TypeScript**, dan **Tailwind CSS** agar cepat dan responsif di desktop maupun ponsel. Lapisan data menggunakan **Cloud Firestore** dengan transaksi atomik dan **Firebase Auth** untuk keamanan akses. Kami juga menyediakan persistensi mode ganda dengan **LocalStorage** untuk kebutuhan simulasi demo dan pengujian lokal. Saat ini seluruh **17 rute aplikasi** sudah terkompilasi bersih dan **22 skenario unit test** lulus 100 persen."

---

## Slide 5: Alur Kerja Pengguna / User Flow (2:45 – 3:30 | 45 detik)

> **Tampilan:** Diagram Alur 4 Langkah

"Alur kerja pengguna dirancang sederhana mengikuti kebiasaan lapangan dalam empat langkah berurutan. Dimulai dari **Produksi Batch** untuk mencatat stok gudang dan tanggal kadaluarsa. Dilanjutkan dengan **Titip Barang** ke toko mitra memakai skema *Bayar di Awal* atau *Sesuai Laku*. Berikutnya, tim lapangan melakukan **Rekap Laku, Tarik Ganti**, atau **Koreksi** bila ada salah catat. Terakhir, pemilik usaha cukup membuka **Laporan & Audit** untuk memantau arus kas bersih, piutang mitra, hingga mencetak dokumen PDF."

---

## Slide 6: Tantangan Teknis & Solusi Implementasi (3:30 – 4:20 | 50 detik)

> **Tampilan:** 4 Tantangan & Solusi Arsitektur

"Selama pengembangan, ada empat tantangan teknis utama yang berhasil kami selesaikan. Untuk mencegah stok minus saat transaksi bersamaan, kami menerapkan kontrak **all-reads-before-writes** pada `runTransaction` Firestore. Agar laporan historis kebal terhadap perubahan harga katalog, setiap transaksi menyimpan **price snapshot**. Untuk menjaga integritas audit, jurnal kejadian bersifat **append-only** atau tidak boleh dihapus, sehingga pembatalan dilakukan melalui fitur koreksi terkontrol. Terakhir, kami membangun **engine rekonsiliasi** yang membandingkan ulang seluruh riwayat kejadian terhadap saldo aktual."

---

## Slide 7: Kesimpulan, Rencana Lanjutan, & Transisi Live Demo (4:20 – 5:00 | 40 detik)

> **Tampilan:** Slide Penutup

"Sebagai penutup, seluruh alur konsinyasi dan pelaporan Warisan Mandeh telah tervalidasi dengan **22 unit test lulus**. Untuk langkah penyempurnaan berikutnya, kami menjadwalkan pemulihan sintaks baris pertama `firestore.rules`, penyelesaian satu peringatan lint pada `AppShell.tsx`, serta modularisasi halaman besar dan pengujian integrasi dengan *Firebase Emulator Suite*."

*(Kalimat Transisi ke Live Demo — ucapkan dengan antusias):*  
**"Agar Bapak dan Ibu dapat melihat langsung bagaimana alur transaksi, koreksi catatan, hingga audit integritas data ini bekerja secara nyata, mari kita langsung beralih ke sesi Live Demo aplikasi Warisan Mandeh."**
