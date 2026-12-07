import { useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Plus, Receipt, TrendingDown, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import {
  formatJam,
  formatRupiah,
  formatTanggal,
  namaPelanggan,
  toDateString,
} from "@/lib/format";
import {
  addDays,
  dailyTotals,
  fetchItems,
  fetchSales,
  sumTotal,
  topProducts,
  type DayPoint,
  type SaleRow,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

const compact = new Intl.NumberFormat("id-ID", { notation: "compact" });

export default function HomePage() {
  const { profile } = useAuth();
  const [hari, setHari] = useState<7 | 30>(7);

  const today = toDateString();
  const kemarin = addDays(today, -1);
  const awalBulan = today.slice(0, 8) + "01";
  const awal7 = addDays(today, -6);
  const awalGrafik = addDays(today, -(hari - 1));
  // Satu pengambilan data cukup untuk kartu ringkasan dan grafik
  const awalData = [awalBulan, addDays(today, -29), kemarin].sort()[0];

  const salesQ = useQuery({
    queryKey: ["sales", "dashboard", awalData, today],
    queryFn: () => fetchSales(awalData, today),
  });

  const itemsQ = useQuery({
    queryKey: ["sales", "dashboard-items", awalGrafik, today],
    queryFn: () => fetchItems(awalGrafik, today),
  });

  const terakhirQ = useQuery({
    queryKey: ["sales", "terakhir"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select("id, tanggal, created_at, total, metode_bayar, customers(nama)")
        .order("tanggal", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return (data ?? []) as unknown as SaleRow[];
    },
  });

  const sales = salesQ.data ?? [];
  const kartu = [
    { label: "Hari ini", rows: sales.filter((s) => s.tanggal === today) },
    { label: "7 hari terakhir", rows: sales.filter((s) => s.tanggal >= awal7) },
    { label: "Bulan ini", rows: sales.filter((s) => s.tanggal >= awalBulan) },
  ];

  const totalHariIni = sumTotal(kartu[0].rows);
  const totalKemarin = sumTotal(sales.filter((s) => s.tanggal === kemarin));
  const selisihPersen =
    totalKemarin > 0
      ? Math.round(((totalHariIni - totalKemarin) / totalKemarin) * 100)
      : null;

  const chart = dailyTotals(
    sales.filter((s) => s.tanggal >= awalGrafik),
    awalGrafik,
    today,
  );
  const adaPenjualanGrafik = chart.some((d) => d.total > 0);
  const produk = topProducts(itemsQ.data ?? []).slice(0, 5);
  const maxOmzet = produk[0]?.omzet ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            Halo{profile?.nama ? `, ${profile.nama}` : ""}
          </h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan penjualan toko.
          </p>
        </div>
        {/* Di HP sudah ada tombol Catat di bilah bawah */}
        <Button asChild className="hidden md:inline-flex">
          <Link to="/penjualan/baru">
            <Plus /> Penjualan baru
          </Link>
        </Button>
      </div>

      {salesQ.isPending && <ListSkeleton />}
      {salesQ.error && (
        <ErrorState
          message={salesQ.error.message}
          onRetry={() => salesQ.refetch()}
        />
      )}

      {salesQ.data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {kartu.map((k, i) => (
              <div
                key={k.label}
                className={cn(
                  "rounded-lg border p-3 sm:p-4",
                  i === 0 && "col-span-2 sm:col-span-1",
                )}
              >
                <p className="text-sm text-muted-foreground">{k.label}</p>
                <p
                  className={cn(
                    "font-bold tabular-nums",
                    i === 0 ? "text-3xl sm:text-2xl" : "text-lg sm:text-2xl",
                  )}
                >
                  {formatRupiah(sumTotal(k.rows))}
                </p>
                <p className="text-sm text-muted-foreground">
                  {k.rows.length} transaksi
                </p>
                {i === 0 && (
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                    <span>Kemarin {formatRupiah(totalKemarin)}</span>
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
            ))}
          </div>

          <section className="rounded-lg border p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">Tren penjualan harian</h2>
              <div className="flex gap-1">
                {([7, 30] as const).map((n) => (
                  <Button
                    key={n}
                    size="sm"
                    variant={hari === n ? "default" : "outline"}
                    aria-pressed={hari === n}
                    onClick={() => setHari(n)}
                  >
                    {n} hari
                  </Button>
                ))}
              </div>
            </div>
            {adaPenjualanGrafik ? (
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
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Belum ada penjualan dalam {hari} hari terakhir.
              </p>
            )}
          </section>

          <section className="rounded-lg border p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-semibold">Transaksi terakhir</h2>
              <Button asChild variant="ghost" size="sm">
                <Link to="/penjualan">
                  Lihat semua <ChevronRight />
                </Link>
              </Button>
            </div>
            {terakhirQ.isPending && (
              <p className="text-sm text-muted-foreground">Memuat...</p>
            )}
            {terakhirQ.error && (
              <p className="text-sm text-destructive">
                Transaksi terakhir gagal dimuat.
              </p>
            )}
            {terakhirQ.data && terakhirQ.data.length === 0 && (
              <EmptyState
                icon={Receipt}
                title="Belum ada penjualan"
                description="Catat penjualan pertamamu dengan tombol Catat."
                action={
                  <Button asChild>
                    <Link to="/penjualan/baru">
                      <Plus /> Catat penjualan
                    </Link>
                  </Button>
                }
              />
            )}
            <ul className="flex flex-col divide-y">
              {terakhirQ.data?.map((s) => (
                <li key={s.id}>
                  <Link
                    to={`/penjualan/${s.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 hover:bg-accent/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {namaPelanggan(s.customers?.nama)}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {formatTanggal(s.tanggal)} · {formatJam(s.created_at)}
                        {s.metode_bayar ? ` · ${s.metode_bayar}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold">
                      {formatRupiah(s.total)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg border p-4">
            <h2 className="mb-3 font-semibold">
              Produk terlaris ({hari} hari terakhir)
            </h2>
            {itemsQ.isPending && (
              <p className="text-sm text-muted-foreground">Memuat...</p>
            )}
            {itemsQ.error && (
              <p className="text-sm text-destructive">
                Produk terlaris gagal dimuat.
              </p>
            )}
            {itemsQ.data && produk.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Belum ada penjualan pada periode ini.
              </p>
            )}
            <ol className="flex flex-col gap-3">
              {produk.map((p, i) => (
                <li key={p.nama} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">
                      {i + 1}. {p.nama}
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      {p.qty} terjual · {formatRupiah(p.omzet)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted">
                    <div
                      className={cn("h-2 rounded-full bg-primary")}
                      style={{
                        width: `${maxOmzet ? (p.omzet / maxOmzet) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
