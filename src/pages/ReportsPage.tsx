import { useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, FileText, Receipt, TrendingDown, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { exportExcel, exportPdf } from "@/lib/export";
import { formatRupiah, formatTanggal } from "@/lib/format";
import {
  addDays,
  buildReport,
  dailyTotals,
  fetchItems,
  fetchSales,
  presetRange,
  sumTotal,
  type DayPoint,
  type PresetKey,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

const presets: { key: PresetKey; label: string }[] = [
  { key: "hari-ini", label: "Hari ini" },
  { key: "7-hari", label: "7 hari" },
  { key: "bulan-ini", label: "Bulan ini" },
  { key: "bulan-lalu", label: "Bulan lalu" },
];

const LIST_LIMIT = 100;
// Grafik harian disembunyikan untuk rentang yang terlalu panjang (batang jadi terlalu rapat)
const CHART_MAX_DAYS = 92;

const compact = new Intl.NumberFormat("id-ID", { notation: "compact" });

export default function ReportsPage() {
  // Periode disimpan di alamat halaman supaya tidak hilang saat kembali dari halaman lain
  const [params, setParams] = useSearchParams();
  const awal = presetRange("bulan-ini");
  const dari = params.has("dari") ? (params.get("dari") ?? "") : awal.dari;
  const sampai = params.has("sampai")
    ? (params.get("sampai") ?? "")
    : awal.sampai;
  const setRange = (r: { dari: string; sampai: string }) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("dari", r.dari);
        next.set("sampai", r.sampai);
        return next;
      },
      { replace: true },
    );

  const [busy, setBusy] = useState<"excel" | "pdf" | null>(null);
  const rentangValid = Boolean(dari && sampai && dari <= sampai);
  const presetAktif =
    presets.find((p) => {
      const r = presetRange(p.key);
      return r.dari === dari && r.sampai === sampai;
    })?.key ?? "";

  const hariRentang = rentangValid
    ? Math.round((Date.parse(sampai) - Date.parse(dari)) / 86400000) + 1
    : 0;
  // Periode pembanding: rentang yang sama panjang tepat sebelum periode ini
  const prevSampai = rentangValid ? addDays(dari, -1) : "";
  const prevDari = rentangValid ? addDays(dari, -hariRentang) : "";

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["sales", "laporan", dari, sampai],
    enabled: rentangValid,
    queryFn: async () => {
      const [sales, items] = await Promise.all([
        fetchSales(dari, sampai),
        fetchItems(dari, sampai),
      ]);
      return buildReport(dari, sampai, sales, items);
    },
  });

  const prevQ = useQuery({
    queryKey: ["sales", "laporan-sebelumnya", prevDari, prevSampai],
    enabled: rentangValid,
    queryFn: () => fetchSales(prevDari, prevSampai),
  });

  const prevTotal = prevQ.data ? sumTotal(prevQ.data) : null;
  const selisihPersen =
    data && prevTotal !== null && prevTotal > 0
      ? Math.round(((data.total - prevTotal) / prevTotal) * 100)
      : null;

  const chart =
    data && hariRentang > 0 && hariRentang <= CHART_MAX_DAYS
      ? dailyTotals(data.sales, dari, sampai)
      : [];

  const onExport = async (kind: "excel" | "pdf") => {
    if (!data) return;
    setBusy(kind);
    try {
      if (kind === "excel") await exportExcel(data);
      else await exportPdf(data);
    } catch {
      toast.error("Gagal membuat file. Coba lagi.");
    } finally {
      setBusy(null);
    }
  };

  const transaksiTerbaru = data ? [...data.sales].reverse().slice(0, LIST_LIMIT) : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Laporan</h1>
        <p className="text-sm text-muted-foreground">
          {rentangValid
            ? `${formatTanggal(dari)} – ${formatTanggal(sampai)}`
            : "Pilih periode, lalu unduh sebagai Excel atau PDF."}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <ToggleGroup
          type="single"
          aria-label="Periode cepat"
          value={presetAktif}
          onValueChange={(v) => {
            if (v) setRange(presetRange(v as PresetKey));
          }}
        >
          {presets.map((p) => (
            <ToggleGroupItem key={p.key} value={p.key}>
              {p.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="dari" className="text-sm font-medium">
              Dari tanggal
            </label>
            <Input
              id="dari"
              type="date"
              value={dari}
              onChange={(e) => setRange({ dari: e.target.value, sampai })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sampai" className="text-sm font-medium">
              Sampai tanggal
            </label>
            <Input
              id="sampai"
              type="date"
              value={sampai}
              onChange={(e) => setRange({ dari, sampai: e.target.value })}
            />
          </div>
        </div>
        {!rentangValid && (
          <p className="text-sm text-destructive">
            Tanggal awal harus sebelum atau sama dengan tanggal akhir.
          </p>
        )}
      </div>

      {rentangValid && isPending && <ListSkeleton />}
      {error && (
        <ErrorState message={error.message} onRetry={() => refetch()} />
      )}

      {data && (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => onExport("excel")}
              disabled={busy !== null || isFetching || data.jumlah === 0}
            >
              <FileSpreadsheet />
              {busy === "excel" ? "Membuat file..." : "Unduh Excel"}
            </Button>
            <Button
              variant="outline"
              onClick={() => onExport("pdf")}
              disabled={busy !== null || isFetching || data.jumlah === 0}
            >
              <FileText />
              {busy === "pdf" ? "Membuat file..." : "Unduh PDF"}
            </Button>
          </div>

          {data.jumlah === 0 ? (
            <EmptyState
              icon={Receipt}
              title="Tidak ada penjualan pada periode ini"
              description="Coba pilih periode lain."
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                <div className="col-span-2 rounded-lg border p-3 sm:col-span-1 sm:p-4">
                  <p className="text-sm text-muted-foreground">Total penjualan</p>
                  <p className="text-3xl font-bold tabular-nums sm:text-2xl">
                    {formatRupiah(data.total)}
                  </p>
                  {prevTotal !== null && (
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                      <span>Periode sebelumnya {formatRupiah(prevTotal)}</span>
                      {selisihPersen !== null && (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 font-medium",
                            selisihPersen >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-destructive",
                          )}
                        >
                          {selisihPersen >= 0 ? (
                            <TrendingUp className="size-4" />
                          ) : (
                            <TrendingDown className="size-4" />
                          )}
                          {selisihPersen > 0 ? "+" : ""}
                          {selisihPersen}%
                        </span>
                      )}
                    </p>
                  )}
                </div>
                <div className="rounded-lg border p-3 sm:p-4">
                  <p className="text-sm text-muted-foreground">Transaksi</p>
                  <p className="text-lg font-bold tabular-nums sm:text-2xl">
                    {data.jumlah}
                  </p>
                </div>
                <div className="rounded-lg border p-3 sm:p-4">
                  <p className="text-sm text-muted-foreground">Rata-rata</p>
                  <p className="text-lg font-bold tabular-nums sm:text-2xl">
                    {formatRupiah(data.total / data.jumlah)}
                  </p>
                </div>
              </div>

              {chart.length > 1 && (
                <section className="rounded-lg border p-4">
                  <h2 className="mb-3 font-semibold">Penjualan harian</h2>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chart}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tickLine={false}
                          interval="preserveStartEnd"
                          fontSize={12}
                        />
                        <YAxis
                          tickFormatter={(v) => compact.format(Number(v))}
                          width={48}
                          tickLine={false}
                          axisLine={false}
                          fontSize={12}
                        />
                        <Tooltip
                          cursor={{ fill: "var(--muted)" }}
                          contentStyle={{
                            background: "var(--background)",
                            color: "var(--foreground)",
                            border: "1px solid var(--border)",
                            borderRadius: 8,
                          }}
                          formatter={(v) => formatRupiah(Number(v))}
                          labelFormatter={(_, p) => {
                            const t = (p?.[0]?.payload as DayPoint | undefined)
                              ?.tanggal;
                            return t ? formatTanggal(t) : "";
                          }}
                        />
                        <Bar
                          dataKey="total"
                          name="Penjualan"
                          fill="var(--primary)"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              )}

              <section className="flex flex-col gap-2">
                <h2 className="font-semibold">Per metode bayar</h2>
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted text-left">
                      <tr>
                        <th className="px-3 py-2">Metode</th>
                        <th className="px-3 py-2 text-right">Transaksi</th>
                        <th className="px-3 py-2 text-right">Total</th>
                        <th className="px-3 py-2 text-right">Porsi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.byPayment.map((p) => (
                        <tr key={p.metode} className="border-t">
                          <td className="px-3 py-2">{p.metode}</td>
                          <td className="px-3 py-2 text-right">{p.jumlah}</td>
                          <td className="px-3 py-2 text-right">
                            {formatRupiah(p.total)}
                          </td>
                          <td className="px-3 py-2 text-right text-muted-foreground">
                            {data.total > 0
                              ? `${Math.round((p.total / data.total) * 100)}%`
                              : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="flex flex-col gap-2">
                <h2 className="font-semibold">Produk terlaris</h2>
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted text-left">
                      <tr>
                        <th className="px-3 py-2">Produk</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Omzet</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.products.slice(0, 10).map((p) => (
                        <tr key={p.nama} className="border-t">
                          <td className="px-3 py-2">{p.nama}</td>
                          <td className="px-3 py-2 text-right">{p.qty}</td>
                          <td className="px-3 py-2 text-right">
                            {formatRupiah(p.omzet)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="flex flex-col gap-2">
                <h2 className="font-semibold">Transaksi</h2>

                {/* HP: kartu ringkas */}
                <ul className="flex flex-col gap-2 md:hidden">
                  {transaksiTerbaru.map((s) => (
                    <li key={s.id} className="flex flex-col gap-1 rounded-lg border p-3">
                      <span className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate font-medium">
                          {s.nomor_transaksi}
                        </span>
                        <span className="shrink-0 font-semibold">
                          {formatRupiah(s.total)}
                        </span>
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {formatTanggal(s.tanggal)}
                        {s.customers?.nama ? ` · ${s.customers.nama}` : ""}
                        {s.metode_bayar ? ` · ${s.metode_bayar}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Komputer: tabel */}
                <div className="hidden overflow-x-auto rounded-lg border md:block">
                  <table className="w-full text-sm">
                    <thead className="bg-muted text-left">
                      <tr>
                        <th className="px-3 py-2">Tanggal</th>
                        <th className="px-3 py-2">No. transaksi</th>
                        <th className="px-3 py-2">Pelanggan</th>
                        <th className="px-3 py-2">Bayar</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transaksiTerbaru.map((s) => (
                        <tr key={s.id} className="border-t">
                          <td className="px-3 py-2">
                            {formatTanggal(s.tanggal)}
                          </td>
                          <td className="px-3 py-2">{s.nomor_transaksi}</td>
                          <td className="px-3 py-2">
                            {s.customers?.nama ?? "-"}
                          </td>
                          <td className="px-3 py-2">{s.metode_bayar ?? "-"}</td>
                          <td className="px-3 py-2 text-right">
                            {formatRupiah(s.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.sales.length > LIST_LIMIT && (
                  <p className="text-xs text-muted-foreground">
                    Menampilkan {LIST_LIMIT} transaksi terbaru dari{" "}
                    {data.sales.length}. File Excel dan PDF memuat semuanya.
                  </p>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
