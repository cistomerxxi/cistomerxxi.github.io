import { supabase } from "@/lib/supabase";
import { toDateString } from "@/lib/format";

export type SaleRow = {
  id: string;
  tanggal: string;
  created_at: string;
  total: number;
  metode_bayar: string | null;
  customers: { nama: string } | null;
};

export type ItemRow = {
  id: string;
  nama_produk: string;
  qty: number;
  harga_satuan: number;
  subtotal: number;
  sales: { tanggal: string };
};

export type DayPoint = {
  tanggal: string;
  label: string;
  total: number;
  jumlah: number;
};

export type ProductStat = { nama: string; qty: number; omzet: number };
export type PayStat = { metode: string; jumlah: number; total: number };

export type ReportData = {
  dari: string;
  sampai: string;
  sales: SaleRow[];
  items: ItemRow[];
  total: number;
  jumlah: number;
  byPayment: PayStat[];
  products: ProductStat[];
};

// Supabase membatasi 1000 baris per permintaan, jadi data diambil bertahap.
const PAGE = 1000;

async function fetchAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

export function fetchSales(dari: string, sampai: string) {
  return fetchAll<SaleRow>((from, to) =>
    supabase
      .from("sales")
      .select("id, tanggal, created_at, total, metode_bayar, customers(nama)")
      .gte("tanggal", dari)
      .lte("tanggal", sampai)
      .order("tanggal", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id")
      .range(from, to),
  );
}

export function fetchItems(dari: string, sampai: string) {
  return fetchAll<ItemRow>((from, to) =>
    supabase
      .from("sale_items")
      .select("id, nama_produk, qty, harga_satuan, subtotal, sales!inner(tanggal)")
      .gte("sales.tanggal", dari)
      .lte("sales.tanggal", sampai)
      .order("id")
      .range(from, to),
  );
}

/** Menambah (atau mengurangi) hari pada tanggal YYYY-MM-DD */
export function addDays(tanggal: string, n: number) {
  const d = new Date(tanggal + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export type PresetKey = "hari-ini" | "7-hari" | "bulan-ini" | "bulan-lalu";

export function presetRange(key: PresetKey): { dari: string; sampai: string } {
  const now = new Date();
  const today = toDateString(now);
  switch (key) {
    case "hari-ini":
      return { dari: today, sampai: today };
    case "7-hari":
      return { dari: addDays(today, -6), sampai: today };
    case "bulan-ini":
      return { dari: today.slice(0, 8) + "01", sampai: today };
    case "bulan-lalu": {
      const awal = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const akhir = new Date(now.getFullYear(), now.getMonth(), 0);
      return { dari: toDateString(awal), sampai: toDateString(akhir) };
    }
  }
}

export function sumTotal(sales: { total: number }[]) {
  return sales.reduce((s, r) => s + Number(r.total), 0);
}

/** Total per hari, termasuk hari tanpa penjualan (bernilai 0) */
export function dailyTotals(
  sales: SaleRow[],
  dari: string,
  sampai: string,
): DayPoint[] {
  const map = new Map<string, { total: number; jumlah: number }>();
  for (const s of sales) {
    const cur = map.get(s.tanggal) ?? { total: 0, jumlah: 0 };
    cur.total += Number(s.total);
    cur.jumlah += 1;
    map.set(s.tanggal, cur);
  }
  const out: DayPoint[] = [];
  for (let t = dari; t <= sampai; t = addDays(t, 1)) {
    const v = map.get(t);
    out.push({
      tanggal: t,
      label: `${t.slice(8, 10)}/${t.slice(5, 7)}`,
      total: v?.total ?? 0,
      jumlah: v?.jumlah ?? 0,
    });
  }
  return out;
}

/** Produk diurutkan dari omzet terbesar */
export function topProducts(items: ItemRow[]): ProductStat[] {
  const map = new Map<string, ProductStat>();
  for (const i of items) {
    const key = i.nama_produk.trim().toLowerCase();
    const cur = map.get(key) ?? { nama: i.nama_produk.trim(), qty: 0, omzet: 0 };
    cur.qty += Number(i.qty);
    cur.omzet += Number(i.subtotal);
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.omzet - a.omzet);
}

export function byPayment(sales: SaleRow[]): PayStat[] {
  const map = new Map<string, PayStat>();
  for (const s of sales) {
    const metode = s.metode_bayar?.trim() || "Tidak dicatat";
    const cur = map.get(metode) ?? { metode, jumlah: 0, total: 0 };
    cur.jumlah += 1;
    cur.total += Number(s.total);
    map.set(metode, cur);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export function buildReport(
  dari: string,
  sampai: string,
  sales: SaleRow[],
  items: ItemRow[],
): ReportData {
  return {
    dari,
    sampai,
    sales,
    items,
    total: sumTotal(sales),
    jumlah: sales.length,
    byPayment: byPayment(sales),
    products: topProducts(items),
  };
}
