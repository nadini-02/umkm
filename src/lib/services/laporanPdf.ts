import type { SheetExcel, Sel, TabelExcel } from '@/lib/utils/xlsx';

/*
 * Export PDF laporan. Isinya mengikuti file Excel: setiap sheet menjadi satu bagian, setiap tabel
 * di sheet itu menjadi tabel PDF bergaris dengan kepala berwarna dan baris total di bawah.
 * Library PDF dimuat saat tombol ditekan (dynamic import) agar tidak membebani halaman.
 */

export interface MetaPdfLaporan {
  judul: string;
  periode: string;
  cakupan: string;
  dicetakPada: string;
}

type SelPdf = { content: string; colSpan?: number; styles?: Record<string, unknown> };

const formatAngka = new Intl.NumberFormat('id-ID');

const HIJAU_KEPALA: [number, number, number] = [209, 250, 229]; // sama dengan warna kepala di Excel
const ABU_GARIS: [number, number, number] = [156, 163, 175];
const ABU_TOTAL: [number, number, number] = [243, 244, 246];
const TEKS_GELAP: [number, number, number] = [17, 24, 39];

function keSelPdf(nilai: Sel): SelPdf {
  if (typeof nilai === 'number' && Number.isFinite(nilai)) {
    return { content: formatAngka.format(nilai), styles: { halign: 'right' } };
  }
  return { content: nilai === null || nilai === undefined ? '' : String(nilai) };
}

function barisPdf(baris: Sel[] | undefined, kolom: number): SelPdf[] {
  const isi = baris ?? [];
  return Array.from({ length: kolom }, (_, c) => keSelPdf(isi[c]));
}

/** Memecah satu tabel sheet menjadi kepala, isi, dan baris total (kaki) untuk PDF. */
export function bagianTabel(sheet: SheetExcel, t: TabelExcel) {
  const ambil = (dari: number, sampai: number) => {
    const rows: Sel[][] = [];
    for (let r = dari; r <= sampai; r++) rows.push(sheet.baris[r] ?? []);
    return rows;
  };
  return {
    kepala: sheet.baris[t.kepala] ?? [],
    isi: ambil(t.kepala + 1, t.akhir),
    kaki: t.barisTotal !== undefined ? [sheet.baris[t.barisTotal] ?? []] : [],
  };
}

/** Menyusun PDF laporan (A4 mendatar) dari sheet yang sama dengan file Excel. */
export async function buatPdfLaporan(sheets: SheetExcel[], meta: MetaPdfLaporan): Promise<ArrayBuffer> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const lebarHalaman = doc.internal.pageSize.getWidth();
  const tinggiHalaman = doc.internal.pageSize.getHeight();
  const margin = 12;
  const yAkhirTabel = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? margin;

  // Kepala dokumen
  doc.setTextColor(...TEKS_GELAP);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('UMKM SNACK WARISAN MANDEH', margin, margin + 4);
  doc.setFontSize(11);
  doc.text(meta.judul, margin, margin + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(75, 85, 99);
  doc.text(`Periode: ${meta.periode}   |   Cakupan: ${meta.cakupan}   |   Dicetak: ${meta.dicetakPada}`, margin, margin + 15.5);
  doc.setDrawColor(...TEKS_GELAP);
  doc.setLineWidth(0.5);
  doc.line(margin, margin + 18.5, lebarHalaman - margin, margin + 18.5);

  let y = margin + 25;

  for (const sheet of sheets) {
    const daftarTabel = sheet.tabel ?? [];
    if (daftarTabel.length === 0) continue;

    // Judul bagian; pindah halaman bila sisa ruang terlalu sempit untuk judul + beberapa baris
    if (y > tinggiHalaman - 35) {
      doc.addPage();
      y = margin + 4;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...TEKS_GELAP);
    doc.text(sheet.nama, margin, y);
    y += 2.5;

    for (const t of daftarTabel) {
      const { kepala, isi, kaki } = bagianTabel(sheet, t);
      const lebar = t.kolom > 8;
      const body: SelPdf[][] =
        isi.length > 0
          ? isi.map((b) => barisPdf(b, t.kolom))
          : [[{ content: 'Tidak ada data pada periode ini.', colSpan: t.kolom, styles: { halign: 'center', textColor: [107, 114, 128] } }]];

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, bottom: 14 },
        theme: 'grid',
        head: [barisPdf(kepala, t.kolom)],
        body,
        foot: kaki.map((b) => barisPdf(b, t.kolom)),
        showHead: 'everyPage',
        showFoot: 'lastPage',
        styles: {
          font: 'helvetica',
          fontSize: lebar ? 7 : 8.5,
          cellPadding: lebar ? 1.2 : 1.8,
          lineColor: ABU_GARIS,
          lineWidth: 0.15,
          textColor: TEKS_GELAP,
          valign: 'middle',
        },
        headStyles: { fillColor: HIJAU_KEPALA, textColor: TEKS_GELAP, fontStyle: 'bold' },
        footStyles: { fillColor: ABU_TOTAL, textColor: TEKS_GELAP, fontStyle: 'bold' },
        // Tabel sempit (mis. Ringkasan) tidak perlu selebar halaman
        tableWidth: t.kolom <= 2 ? 140 : 'auto',
      });
      y = yAkhirTabel() + 5;
    }
    y += 3;
  }

  // Kaki halaman: nomor halaman
  const jumlahHalaman = doc.getNumberOfPages();
  for (let i = 1; i <= jumlahHalaman; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text(`Warisan Mandeh - ${meta.judul} - ${meta.periode}`, margin, tinggiHalaman - 6);
    doc.text(`Halaman ${i} dari ${jumlahHalaman}`, lebarHalaman - margin, tinggiHalaman - 6, { align: 'right' });
  }

  return doc.output('arraybuffer');
}
