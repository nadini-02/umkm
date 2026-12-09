/*
 * Penulis file Excel (.xlsx) kecil tanpa dependensi.
 *
 * File .xlsx adalah arsip ZIP berisi beberapa berkas XML (format Office Open XML). Modul ini menyusun
 * XML-nya dan membungkusnya dalam ZIP tanpa kompresi (metode "stored"), yang dibaca Excel, LibreOffice,
 * dan Google Sheets. Cukup untuk laporan: banyak sheet, teks, angka, baris tebal, lebar kolom,
 * tabel bergaris (border) dengan kepala berwarna, filter, dan baris kepala yang dibekukan.
 */

export type Sel = string | number | null | undefined;

/** Satu tabel di dalam sheet: kepala, isi, dan (opsional) baris total. Indeks baris mulai 0. */
export interface TabelExcel {
  /** Baris kepala tabel (diberi warna latar, tebal, dan border). */
  kepala: number;
  /** Baris data terakhir tabel (tanpa baris total). */
  akhir: number;
  /** Jumlah kolom tabel, mulai dari kolom A. */
  kolom: number;
  /** Pasang filter (AutoFilter) pada kepala s.d. baris data terakhir. Excel hanya mengizinkan satu filter per sheet: yang pertama dipakai. */
  filter?: boolean;
  /**
   * Baris total (ber-border). Taruh minimal satu baris kosong di bawah data: Excel memperluas area filter
   * ke baris yang menempel, sehingga total yang menempel akan ikut tersaring dan terurut.
   */
  barisTotal?: number;
}

export interface SheetExcel {
  /** Nama tab sheet (dipotong ke 31 karakter, karakter terlarang diganti). */
  nama: string;
  baris: Sel[][];
  /** Lebar kolom dalam satuan karakter, urut dari kolom A. */
  lebarKolom?: number[];
  /** Indeks baris (mulai 0) yang dicetak tebal, misalnya judul dan baris total. */
  barisTebal?: number[];
  /** Area tabel yang diberi border dan gaya kepala. */
  tabel?: TabelExcel[];
  /** Jumlah baris teratas yang dibekukan (tetap terlihat saat menggulir). */
  bekukanBaris?: number;
}

// Gaya sel = indeks cellXfs di styles.xml. Urutan harus sama dengan daftar <xf> di STYLES_XML.
// 0 teks | 1 teks tebal | 2 angka | 3 angka tebal | 4-7 sama tetapi ber-border | 8 kepala teks | 9 kepala angka
function indeksGaya(o: { tebal: boolean; angka: boolean; border: boolean; kepala: boolean }): number {
  if (o.kepala) return o.angka ? 9 : 8;
  return (o.border ? 4 : 0) + (o.angka ? 2 : 0) + (o.tebal ? 1 : 0);
}

const enc = new TextEncoder();

function escapeXml(teks: string): string {
  return teks
    // Karakter kontrol tidak sah di XML 1.0 (kecuali tab, baris baru, carriage return)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Huruf kolom Excel dari indeks mulai 0: 0 → A, 25 → Z, 26 → AA. */
export function hurufKolom(indeks: number): string {
  let n = indeks + 1;
  let hasil = '';
  while (n > 0) {
    const sisa = (n - 1) % 26;
    hasil = String.fromCharCode(65 + sisa) + hasil;
    n = Math.floor((n - 1) / 26);
  }
  return hasil;
}

export function namaSheetAman(nama: string, terpakai: Set<string>): string {
  const dasar = nama.replace(/[\\/?*[\]:]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || 'Sheet';
  let hasil = dasar;
  let i = 2;
  while (terpakai.has(hasil.toLowerCase())) {
    const akhiran = ` (${i++})`;
    hasil = dasar.slice(0, 31 - akhiran.length) + akhiran;
  }
  terpakai.add(hasil.toLowerCase());
  return hasil;
}

/** Rentang filter sheet dalam notasi A1 (mis. "A1:N7"), atau null bila tidak ada filter. */
export function rentangFilter(sheet: SheetExcel): string | null {
  const t = sheet.tabel?.find((x) => x.filter);
  if (!t) return null;
  return `A${t.kepala + 1}:${hurufKolom(t.kolom - 1)}${t.akhir + 1}`;
}

function xmlSheet(sheet: SheetExcel): string {
  const tebal = new Set(sheet.barisTebal ?? []);
  const tabel = sheet.tabel ?? [];
  const kolom = (sheet.lebarKolom ?? [])
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const dalamTabel = (t: TabelExcel, r: number) => (r >= t.kepala && r <= t.akhir) || r === t.barisTotal;
  const posisiTabel = (r: number, c: number) => tabel.find((t) => dalamTabel(t, r) && c < t.kolom);

  const jumlahBaris = Math.max(sheet.baris.length, ...tabel.map((t) => Math.max(t.akhir, t.barisTotal ?? 0) + 1));
  const barisXml: string[] = [];
  for (let r = 0; r < jumlahBaris; r++) {
    const baris = sheet.baris[r] ?? [];
    const lebar = Math.max(baris.length, ...tabel.filter((t) => dalamTabel(t, r)).map((t) => t.kolom));
    const sel: string[] = [];
    for (let c = 0; c < lebar; c++) {
      const nilai = baris[c];
      const t = posisiTabel(r, c);
      const kosong = nilai === null || nilai === undefined || nilai === '';
      // Sel kosong di luar tabel tidak ditulis; di dalam tabel tetap ditulis agar border-nya tampil.
      if (kosong && !t) continue;
      const ref = `${hurufKolom(c)}${r + 1}`;
      const angka = typeof nilai === 'number' && Number.isFinite(nilai);
      const s = indeksGaya({ tebal: tebal.has(r), angka, border: Boolean(t), kepala: t?.kepala === r });
      if (kosong) sel.push(`<c r="${ref}" s="${s}"/>`);
      else if (angka) sel.push(`<c r="${ref}" s="${s}"><v>${nilai}</v></c>`);
      else sel.push(`<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(nilai))}</t></is></c>`);
    }
    barisXml.push(`<row r="${r + 1}">${sel.join('')}</row>`);
  }

  const bekukan = sheet.bekukanBaris ?? 0;
  const tampilan =
    bekukan > 0
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${bekukan}" topLeftCell="A${bekukan + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : '';
  const filter = rentangFilter(sheet);

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    tampilan +
    (kolom ? `<cols>${kolom}</cols>` : '') +
    `<sheetData>${barisXml.join('')}</sheetData>` +
    (filter ? `<autoFilter ref="${filter}"/>` : '') +
    '</worksheet>'
  );
}

const XF_BIASA = (numFmt: number, font: number, border: number) =>
  `<xf numFmtId="${numFmt}" fontId="${font}" fillId="0" borderId="${border}" xfId="0"` +
  `${numFmt ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}${border ? ' applyBorder="1"' : ''}/>`;

const XF_KEPALA = (numFmt: number) =>
  `<xf numFmtId="${numFmt}" fontId="1" fillId="2" borderId="1" xfId="0"${numFmt ? ' applyNumberFormat="1"' : ''}` +
  ' applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>';

const GARIS = '<left style="thin"><color rgb="FF9CA3AF"/></left><right style="thin"><color rgb="FF9CA3AF"/></right>' +
  '<top style="thin"><color rgb="FF9CA3AF"/></top><bottom style="thin"><color rgb="FF9CA3AF"/></bottom><diagonal/>';

const STYLES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFD1FAE5"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${GARIS}</border></borders>` +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="10">' +
  // 0-3 tanpa border, 4-7 ber-border: teks, teks tebal, angka, angka tebal
  XF_BIASA(0, 0, 0) + XF_BIASA(0, 1, 0) + XF_BIASA(3, 0, 0) + XF_BIASA(3, 1, 0) +
  XF_BIASA(0, 0, 1) + XF_BIASA(0, 1, 1) + XF_BIASA(3, 0, 1) + XF_BIASA(3, 1, 1) +
  // 8-9 kepala tabel: teks, angka
  XF_KEPALA(0) + XF_KEPALA(3) +
  '</cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '</styleSheet>';

/** Menyusun workbook .xlsx dari daftar sheet. */
export function buatXlsx(sheets: SheetExcel[]): Uint8Array {
  if (sheets.length === 0) throw new Error('Workbook butuh minimal satu sheet.');
  const terpakai = new Set<string>();
  const nama = sheets.map((s) => namaSheetAman(s.nama, terpakai));

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    sheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    '</Types>';

  const rootRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbook =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' +
    nama.map((n, i) => `<sheet name="${escapeXml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
    '</sheets>' +
    xmlNamaFilter(sheets, nama) +
    '</workbook>';

  const workbookRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  return buatZip([
    { nama: '[Content_Types].xml', isi: contentTypes },
    { nama: '_rels/.rels', isi: rootRels },
    { nama: 'xl/workbook.xml', isi: workbook },
    { nama: 'xl/_rels/workbook.xml.rels', isi: workbookRels },
    { nama: 'xl/styles.xml', isi: STYLES_XML },
    ...sheets.map((s, i) => ({ nama: `xl/worksheets/sheet${i + 1}.xml`, isi: xmlSheet(s) })),
  ]);
}

/** Nama tersembunyi _FilterDatabase per sheet ber-filter, seperti yang ditulis Excel sendiri. */
function xmlNamaFilter(sheets: SheetExcel[], nama: string[]): string {
  const isi = sheets
    .map((sh, i) => {
      const r = rentangFilter(sh);
      if (!r) return '';
      const [a, b] = r.split(':').map((x) => x.replace(/^([A-Z]+)(\d+)$/, '$$$1$$$2'));
      const namaSheet = `'${nama[i].replace(/'/g, "''")}'`;
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${escapeXml(`${namaSheet}!${a}:${b}`)}</definedName>`;
    })
    .join('');
  return isi ? `<definedNames>${isi}</definedNames>` : '';
}

// ---------------- ZIP (stored, tanpa kompresi) ----------------

const TABEL_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = TABEL_CRC[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buatZip(berkas: { nama: string; isi: string }[]): Uint8Array {
  const DOS_WAKTU = 0; // 00:00:00
  const DOS_TANGGAL = (0 << 9) | (1 << 5) | 1; // 1 Januari 1980

  const lokal: Uint8Array[] = [];
  const pusat: Uint8Array[] = [];
  let offset = 0;

  for (const b of berkas) {
    const nama = enc.encode(b.nama);
    const data = enc.encode(b.isi);
    const crc = crc32(data);

    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true); // tanda local file header
    header.setUint16(4, 20, true); // versi minimal
    header.setUint16(6, 0x0800, true); // flag: nama berkas UTF-8
    header.setUint16(8, 0, true); // metode: stored
    header.setUint16(10, DOS_WAKTU, true);
    header.setUint16(12, DOS_TANGGAL, true);
    header.setUint32(14, crc, true);
    header.setUint32(18, data.length, true);
    header.setUint32(22, data.length, true);
    header.setUint16(26, nama.length, true);
    header.setUint16(28, 0, true);
    lokal.push(new Uint8Array(header.buffer), nama, data);

    const pc = new DataView(new ArrayBuffer(46));
    pc.setUint32(0, 0x02014b50, true); // tanda central directory
    pc.setUint16(4, 20, true);
    pc.setUint16(6, 20, true);
    pc.setUint16(8, 0x0800, true);
    pc.setUint16(10, 0, true);
    pc.setUint16(12, DOS_WAKTU, true);
    pc.setUint16(14, DOS_TANGGAL, true);
    pc.setUint32(16, crc, true);
    pc.setUint32(20, data.length, true);
    pc.setUint32(24, data.length, true);
    pc.setUint16(28, nama.length, true);
    pc.setUint32(42, offset, true);
    pusat.push(new Uint8Array(pc.buffer), nama);

    offset += 30 + nama.length + data.length;
  }

  const ukuranPusat = pusat.reduce((a, b) => a + b.length, 0);
  const akhir = new DataView(new ArrayBuffer(22));
  akhir.setUint32(0, 0x06054b50, true); // tanda end of central directory
  akhir.setUint16(8, berkas.length, true);
  akhir.setUint16(10, berkas.length, true);
  akhir.setUint32(12, ukuranPusat, true);
  akhir.setUint32(16, offset, true);

  const bagian = [...lokal, ...pusat, new Uint8Array(akhir.buffer)];
  const total = bagian.reduce((a, b) => a + b.length, 0);
  const hasil = new Uint8Array(total);
  let pos = 0;
  for (const p of bagian) {
    hasil.set(p, pos);
    pos += p.length;
  }
  return hasil;
}
