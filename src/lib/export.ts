import { formatJam, formatRupiah, formatTanggal } from "@/lib/format";
import type { ReportData } from "@/lib/reports";

async function loadExcelJS() {
  const mod = await import("exceljs");
  return ((mod as unknown as { default?: typeof mod }).default ??
    mod) as typeof mod;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const RUPIAH_FMT = '"Rp" #,##0';

export async function exportExcel(r: ReportData) {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();

  // Ringkasan
  const ws = wb.addWorksheet("Ringkasan");
  ws.columns = [{ width: 32 }, { width: 16 }, { width: 20 }];
  ws.addRow(["Laporan Penjualan"]).font = { bold: true, size: 14 };
  ws.addRow(["Periode", `${r.dari} s/d ${r.sampai}`]);
  ws.addRow(["Jumlah transaksi", r.jumlah]);
  ws.addRow(["Total penjualan", r.total]).getCell(2).numFmt = RUPIAH_FMT;
  ws.addRow([]);
  ws.addRow(["Metode bayar", "Transaksi", "Total"]).font = { bold: true };
  for (const p of r.byPayment) {
    ws.addRow([p.metode, p.jumlah, p.total]).getCell(3).numFmt = RUPIAH_FMT;
  }
  ws.addRow([]);
  ws.addRow(["Produk (urut omzet)", "Qty", "Omzet"]).font = { bold: true };
  for (const p of r.products) {
    ws.addRow([p.nama, p.qty, p.omzet]).getCell(3).numFmt = RUPIAH_FMT;
  }

  // Transaksi
  const wt = wb.addWorksheet("Transaksi");
  wt.columns = [
    { header: "Tanggal", key: "tanggal", width: 14 },
    { header: "Jam", key: "jam", width: 10 },
    { header: "Pelanggan", key: "pelanggan", width: 24 },
    { header: "Metode Bayar", key: "metode", width: 16 },
    { header: "Total", key: "total", width: 18 },
  ];
  wt.getRow(1).font = { bold: true };
  wt.getColumn("tanggal").numFmt = "yyyy-mm-dd";
  wt.getColumn("total").numFmt = RUPIAH_FMT;
  for (const s of r.sales) {
    wt.addRow({
      tanggal: new Date(s.tanggal + "T00:00:00Z"),
      jam: formatJam(s.created_at),
      pelanggan: s.customers?.nama ?? "",
      metode: s.metode_bayar ?? "",
      total: Number(s.total),
    });
  }

  // Item
  const wi = wb.addWorksheet("Item");
  wi.columns = [
    { header: "Tanggal", key: "tanggal", width: 14 },
    { header: "Produk", key: "produk", width: 40 },
    { header: "Qty", key: "qty", width: 10 },
    { header: "Harga Satuan", key: "harga", width: 18 },
    { header: "Subtotal", key: "subtotal", width: 18 },
  ];
  wi.getRow(1).font = { bold: true };
  wi.getColumn("tanggal").numFmt = "yyyy-mm-dd";
  wi.getColumn("harga").numFmt = RUPIAH_FMT;
  wi.getColumn("subtotal").numFmt = RUPIAH_FMT;
  const items = [...r.items].sort((a, b) =>
    a.sales.tanggal === b.sales.tanggal
      ? a.nama_produk.localeCompare(b.nama_produk)
      : a.sales.tanggal.localeCompare(b.sales.tanggal),
  );
  for (const i of items) {
    wi.addRow({
      tanggal: new Date(i.sales.tanggal + "T00:00:00Z"),
      produk: i.nama_produk,
      qty: Number(i.qty),
      harga: Number(i.harga_satuan),
      subtotal: Number(i.subtotal),
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  saveBlob(
    new Blob([buffer as unknown as BlobPart], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `laporan-penjualan_${r.dari}_${r.sampai}.xlsx`,
  );
}

export async function exportPdf(r: ReportData) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 14;
  const right = 196;
  const bottom = 282;
  let y = 16;

  const money = (n: number) => formatRupiah(n).replace(/\u00a0/g, " ");
  const clip = (s: string, n: number) =>
    s.length > n ? s.slice(0, n - 3) + "..." : s;
  const ensure = (h: number) => {
    if (y + h > bottom) {
      doc.addPage();
      y = 16;
    }
  };
  const heading = (t: string) => {
    ensure(16);
    y += 4;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(t, left, y);
    y += 6;
  };
  const line = (
    cols: { t: string; x: number; right?: boolean }[],
    bold = false,
  ) => {
    ensure(6);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(9);
    for (const c of cols) {
      doc.text(c.t, c.x, y, c.right ? { align: "right" } : undefined);
    }
    y += 5.5;
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Laporan Penjualan", left, y);
  y += 7;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `Periode: ${formatTanggal(r.dari)} - ${formatTanggal(r.sampai)}`,
    left,
    y,
  );
  y += 5;
  doc.text(`Jumlah transaksi: ${r.jumlah}`, left, y);
  y += 5;
  doc.text(`Total penjualan: ${money(r.total)}`, left, y);
  y += 5;
  doc.text(
    `Rata-rata per transaksi: ${money(r.jumlah ? r.total / r.jumlah : 0)}`,
    left,
    y,
  );
  y += 5;

  heading("Per metode bayar");
  line(
    [
      { t: "Metode", x: left },
      { t: "Transaksi", x: 130, right: true },
      { t: "Total", x: right, right: true },
    ],
    true,
  );
  for (const p of r.byPayment) {
    line([
      { t: clip(p.metode, 40), x: left },
      { t: String(p.jumlah), x: 130, right: true },
      { t: money(p.total), x: right, right: true },
    ]);
  }

  heading("Produk terlaris (10 teratas)");
  line(
    [
      { t: "Produk", x: left },
      { t: "Qty", x: 130, right: true },
      { t: "Omzet", x: right, right: true },
    ],
    true,
  );
  for (const p of r.products.slice(0, 10)) {
    line([
      { t: clip(p.nama, 55), x: left },
      { t: String(p.qty), x: 130, right: true },
      { t: money(p.omzet), x: right, right: true },
    ]);
  }

  heading("Daftar transaksi");
  const header = () =>
    line(
      [
        { t: "Tanggal", x: left },
        { t: "Jam", x: left + 28 },
        { t: "Pelanggan", x: left + 46 },
        { t: "Bayar", x: left + 118 },
        { t: "Total", x: right, right: true },
      ],
      true,
    );
  header();
  for (const s of r.sales) {
    if (y + 6 > bottom) {
      doc.addPage();
      y = 16;
      header();
    }
    line([
      { t: s.tanggal, x: left },
      { t: formatJam(s.created_at), x: left + 28 },
      { t: clip(s.customers?.nama ?? "-", 32), x: left + 46 },
      { t: clip(s.metode_bayar ?? "-", 12), x: left + 118 },
      { t: money(Number(s.total)), x: right, right: true },
    ]);
  }

  doc.save(`laporan-penjualan_${r.dari}_${r.sampai}.pdf`);
}
