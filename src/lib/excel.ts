import type { CellValue, Workbook } from "exceljs";
import { z } from "zod";

export const MAX_ROWS = 20000;
// Judul kolom dicari di beberapa baris pertama, jadi file yang punya baris judul di atas tabel tetap terbaca
const HEADER_SCAN_ROWS = 10;

export type ProductImportRow = {
  baris: number;
  nama: string;
  brand: string;
  harga: number;
};

export type RowStatus = "valid" | "error" | "skipped";

export type ParsedRow = {
  baris: number;
  nama: string;
  brand: string;
  harga: string;
  status: RowStatus;
  errors: string[];
  data: ProductImportRow | null;
};

export type ParseResult = { rows: ParsedRow[]; headerError: string | null };

type FieldKey = "nama" | "brand" | "harga";

// Judul kolom dinormalkan: huruf kecil, hanya a-z ("Sales Price" menjadi "salesprice")
const ALIASES: Record<FieldKey, string[]> = {
  nama: ["name", "nama", "namaproduk", "produk"],
  brand: ["brand", "merek", "merk"],
  harga: ["salesprice", "hargajual", "harga", "price"],
};

const rowSchema = z.object({
  nama: z.string().trim().min(1, "Name wajib diisi"),
  brand: z.string().trim(),
  harga: z
    .number({
      required_error: "Sales Price wajib diisi",
      invalid_type_error: "Sales Price harus berupa angka (15000 atau 15.000)",
    })
    .min(0, "Sales Price tidak boleh negatif"),
});

type Primitive = string | number | Date | null;

async function loadExcelJS() {
  const mod = await import("exceljs");
  return ((mod as unknown as { default?: typeof mod }).default ??
    mod) as typeof mod;
}

function prim(v: CellValue): Primitive {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "number" || typeof v === "string") return v;
  if (typeof v === "boolean") return String(v);
  const o = v as unknown as Record<string, unknown>;
  if ("result" in o) return prim(o.result as CellValue);
  if (Array.isArray(o.richText)) {
    return (o.richText as { text: string }[]).map((t) => t.text).join("");
  }
  if (typeof o.text === "string") return o.text;
  return null;
}

function normalizeHeader(v: Primitive) {
  return String(v ?? "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

function matchesAlias(key: FieldKey, name: string) {
  return ALIASES[key].some(
    (a) => a === name || (a.length >= 5 && name.startsWith(a)),
  );
}

function toText(v: Primitive): string {
  if (v === null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
}

/**
 * Harga dari sel. Sel angka dipakai apa adanya. Sel teks boleh memakai "Rp",
 * titik ribuan (15.000), atau desimal (12,5). Teks lain menghasilkan NaN (ditolak).
 */
export function toHarga(v: Primitive): number | undefined {
  if (v === null) return undefined;
  if (typeof v === "number") return Math.round(v * 100) / 100;
  if (v instanceof Date) return NaN;
  const s = v.replace(/rp\.?/gi, "").replace(/\s/g, "");
  if (s === "") return undefined;
  if (/^\d+$/.test(s)) return Number(s);
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    return Number(s.replaceAll(".", "").replace(",", "."));
  }
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replaceAll(",", ""));
  if (/^\d+[.,]\d{1,2}$/.test(s)) return Number(s.replace(",", "."));
  return NaN;
}

export async function parseProductsWorkbook(file: File): Promise<ParseResult> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());

  const ws = wb.worksheets[0];
  if (!ws) return { rows: [], headerError: "File tidak memiliki sheet." };

  // Cari baris judul: yang memuat kolom Name dan Sales Price
  let headerRow = 0;
  const colIndex: Partial<Record<FieldKey, number>> = {};
  for (let r = 1; r <= Math.min(HEADER_SCAN_ROWS, ws.rowCount); r++) {
    const found: Partial<Record<FieldKey, number>> = {};
    ws.getRow(r).eachCell((cell, col) => {
      const name = normalizeHeader(prim(cell.value));
      if (!name) return;
      for (const key of Object.keys(ALIASES) as FieldKey[]) {
        if (!found[key] && matchesAlias(key, name)) found[key] = col;
      }
    });
    if (found.nama && found.harga) {
      headerRow = r;
      Object.assign(colIndex, found);
      break;
    }
  }

  if (!headerRow) {
    return {
      rows: [],
      headerError:
        "Kolom Name dan Sales Price tidak ditemukan. Pastikan judul kolom ada di baris pertama (Name, Brand, Sales Price), atau unduh template.",
    };
  }
  if (ws.rowCount - headerRow > MAX_ROWS) {
    return {
      rows: [],
      headerError: `Maksimal ${MAX_ROWS} baris per impor. Pecah file menjadi beberapa bagian.`,
    };
  }

  const rows: ParsedRow[] = [];
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const raw = {} as Record<FieldKey, Primitive>;
    for (const k of Object.keys(ALIASES) as FieldKey[]) {
      const idx = colIndex[k];
      raw[k] = idx ? prim(row.getCell(idx).value) : null;
    }
    if ((Object.keys(raw) as FieldKey[]).every((k) => toText(raw[k]) === "")) {
      continue;
    }

    const candidate = {
      nama: toText(raw.nama),
      brand: toText(raw.brand),
      harga: toHarga(raw.harga),
    };
    const res = rowSchema.safeParse(candidate);

    rows.push({
      baris: r,
      nama: candidate.nama,
      brand: candidate.brand,
      harga: toText(raw.harga),
      status: res.success ? "valid" : "error",
      errors: res.success ? [] : res.error.issues.map((i) => i.message),
      data: res.success ? { baris: r, ...res.data } : null,
    });
  }

  // Name + Brand yang sama muncul lebih dari sekali: baris paling bawah yang dipakai
  const keyOf = (d: ProductImportRow) =>
    `${d.nama.toLowerCase()}|${d.brand.toLowerCase()}`;
  const lastIndex = new Map<string, number>();
  rows.forEach((r, i) => {
    if (r.data) lastIndex.set(keyOf(r.data), i);
  });
  rows.forEach((r, i) => {
    if (!r.data) return;
    const last = lastIndex.get(keyOf(r.data));
    if (last !== undefined && last !== i) {
      r.status = "skipped";
      r.errors.push(
        `Diganti oleh baris ${rows[last].baris} (Name dan Brand sama)`,
      );
      r.data = null;
    }
  });

  return { rows, headerError: null };
}

async function saveWorkbook(wb: Workbook, filename: string) {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer as unknown as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadTemplate() {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Produk");

  ws.columns = [
    { header: "Name", key: "nama", width: 32 },
    { header: "Brand", key: "brand", width: 20 },
    { header: "Sales Price", key: "harga", width: 16 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.getColumn("harga").numFmt = "#,##0";

  const help = wb.addWorksheet("Petunjuk");
  help.columns = [{ width: 100 }];
  [
    "PETUNJUK PENGISIAN",
    "1. Isi mulai baris kedua di sheet Produk. Satu baris = satu produk.",
    "2. Kolom: Name (wajib), Brand (boleh kosong), Sales Price (wajib).",
    "3. Sales Price berupa angka tanpa simbol, misalnya 15000. Format 15.000 atau Rp 15.000 juga dibaca.",
    "4. Produk dengan Name dan Brand yang sama dengan yang sudah ada tidak digandakan: harganya diperbarui.",
    "5. Bila Name dan Brand yang sama muncul dua kali di file, baris paling bawah yang dipakai.",
    "6. Maksimal 20.000 baris per file.",
  ].forEach((t, i) => {
    const row = help.addRow([t]);
    if (i === 0) row.font = { bold: true };
  });

  await saveWorkbook(wb, "template-impor-produk.xlsx");
}

export async function downloadErrorReport(
  items: { baris: number; nama: string; pesan: string }[],
) {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Masalah");
  ws.columns = [
    { header: "Baris", key: "baris", width: 8 },
    { header: "Name", key: "nama", width: 32 },
    { header: "Masalah", key: "pesan", width: 80 },
  ];
  ws.getRow(1).font = { bold: true };
  items.forEach((i) => ws.addRow(i));
  await saveWorkbook(wb, "laporan-masalah-impor.xlsx");
}
