import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Plus, Receipt, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useDialogs } from "@/components/dialogs";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import {
  formatHari,
  formatJam,
  formatRupiah,
  formatTanggal,
  namaPelanggan,
  toDateString,
} from "@/lib/format";
import type { SaleRow } from "@/lib/reports";

type SaleListRow = SaleRow & {
  sale_items: { nama_produk: string; qty: number }[];
};

const PAGE_SIZE = 30;

const PRESETS = [
  { key: "hari-ini", label: "Hari ini" },
  { key: "7-hari", label: "7 hari" },
  { key: "bulan-ini", label: "Bulan ini" },
  { key: "semua", label: "Semua" },
] as const;

function presetRange(key: string): { dari: string; sampai: string } {
  const now = new Date();
  const hariIni = toDateString(now);
  if (key === "hari-ini") return { dari: hariIni, sampai: hariIni };
  if (key === "7-hari") {
    const awal = new Date(now);
    awal.setDate(awal.getDate() - 6);
    return { dari: toDateString(awal), sampai: hariIni };
  }
  if (key === "bulan-ini") {
    const awal = new Date(now.getFullYear(), now.getMonth(), 1);
    return { dari: toDateString(awal), sampai: hariIni };
  }
  return { dari: "", sampai: "" };
}

/** Contoh: "HANDLE SET HPS.127 ×2, +1 lainnya" */
function ringkasIsi(items: { nama_produk: string; qty: number }[]) {
  if (items.length === 0) return "Tanpa rincian item";
  const [pertama, ...sisa] = items;
  const awal = `${pertama.nama_produk} ×${Number(pertama.qty)}`;
  return sisa.length > 0 ? `${awal}, +${sisa.length} lainnya` : awal;
}

export default function SalesPage() {
  const { isAdmin } = useAuth();
  const { confirm } = useDialogs();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [panelTanggal, setPanelTanggal] = useState(false);

  // Filter disimpan di alamat halaman supaya tidak hilang saat kembali dari halaman lain
  const [params, setParams] = useSearchParams();
  const dari = params.get("dari") ?? "";
  const sampai = params.get("sampai") ?? "";
  const cari = params.get("cari") ?? "";

  const setFilter = (patch: Record<string, string>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );

  const rentangTerbalik = Boolean(dari && sampai && dari > sampai);
  const presetAktif =
    PRESETS.find((p) => {
      const r = presetRange(p.key);
      return r.dari === dari && r.sampai === sampai;
    })?.key ?? "";
  const rentangKhusus = Boolean((dari || sampai) && !presetAktif);

  const sales = useInfiniteQuery({
    queryKey: ["sales", "list", dari, sampai],
    enabled: !rentangTerbalik,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let query = supabase
        .from("sales")
        .select(
          "id, tanggal, created_at, total, metode_bayar, customers(nama), sale_items(nama_produk, qty)",
          { count: "exact" },
        )
        .order("tanggal", { ascending: false })
        .order("created_at", { ascending: false })
        .range(pageParam, pageParam + PAGE_SIZE - 1);
      if (dari) query = query.gte("tanggal", dari);
      if (sampai) query = query.lte("tanggal", sampai);
      const { data, error, count } = await query;
      if (error) throw error;
      return {
        rows: (data ?? []) as unknown as SaleListRow[],
        count: count ?? 0,
      };
    },
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + p.rows.length, 0);
      return last.rows.length > 0 && loaded < last.count ? loaded : undefined;
    },
  });

  const rows = sales.data?.pages.flatMap((p) => p.rows) ?? [];
  const count = sales.data?.pages[0]?.count ?? 0;

  const kata = cari.trim().toLowerCase();
  const shown = kata
    ? rows.filter(
        (s) =>
          namaPelanggan(s.customers?.nama).toLowerCase().includes(kata) ||
          (s.metode_bayar ?? "").toLowerCase().includes(kata) ||
          s.sale_items.some((i) => i.nama_produk.toLowerCase().includes(kata)),
      )
    : rows;
  const total = rows.reduce((sum, s) => sum + Number(s.total), 0);
  const adaFilter = Boolean(dari || sampai || kata);

  // Kelompokkan per hari (data sudah berurutan dari yang terbaru)
  const grup: { tanggal: string; rows: SaleListRow[]; total: number }[] = [];
  for (const s of shown) {
    const terakhir = grup[grup.length - 1];
    if (terakhir && terakhir.tanggal === s.tanggal) {
      terakhir.rows.push(s);
      terakhir.total += Number(s.total);
    } else {
      grup.push({ tanggal: s.tanggal, rows: [s], total: Number(s.total) });
    }
  }

  const remove = useMutation<void, Error, string>({
    mutationFn: async (id) => {
      const { error } = await supabase.from("sales").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Penjualan dihapus");
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (e) => toast.error(friendlyError(e.message)),
  });

  const onDelete = async (s: SaleListRow) => {
    const ok = await confirm({
      title: "Hapus transaksi?",
      message: `Penjualan ${namaPelanggan(s.customers?.nama)} pada ${formatTanggal(s.tanggal)} (${formatRupiah(s.total)}) akan dihapus dan tidak bisa dikembalikan.`,
      confirmLabel: "Hapus",
      destructive: true,
    });
    if (ok) remove.mutate(s.id);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Penjualan</h1>
        <Button asChild className="hidden md:inline-flex">
          <Link to="/penjualan/baru">
            <Plus /> Penjualan baru
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Cari transaksi"
              placeholder="Cari barang atau pelanggan"
              autoComplete="off"
              className="pl-9"
              value={cari}
              onChange={(e) => setFilter({ cari: e.target.value })}
            />
          </div>
          <Button
            type="button"
            variant={panelTanggal || rentangKhusus ? "default" : "outline"}
            size="icon"
            aria-label="Pilih rentang tanggal"
            aria-expanded={panelTanggal}
            onClick={() => setPanelTanggal((v) => !v)}
          >
            <SlidersHorizontal />
          </Button>
        </div>

        <ToggleGroup
          type="single"
          aria-label="Rentang cepat"
          className="grid grid-cols-4 gap-2.5 p-1"
          value={presetAktif}
          onValueChange={(v) => {
            if (v) setFilter(presetRange(v));
          }}
        >
          {PRESETS.map((p) => (
            <ToggleGroupItem key={p.key} value={p.key} className="min-w-0 px-1 text-[13px] sm:text-sm">
              {p.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {(panelTanggal || rentangTerbalik) && (
          <div className="flex flex-col gap-3 rounded-lg border p-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="dari" className="text-sm font-medium">
                  Dari tanggal
                </label>
                <Input
                  id="dari"
                  type="date"
                  value={dari}
                  onChange={(e) => setFilter({ dari: e.target.value })}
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
                  onChange={(e) => setFilter({ sampai: e.target.value })}
                />
              </div>
            </div>
            {rentangTerbalik && (
              <p className="text-sm text-destructive">
                Tanggal awal harus sebelum atau sama dengan tanggal akhir.
              </p>
            )}
          </div>
        )}

        {adaFilter && (
          <div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFilter({ dari: "", sampai: "", cari: "" })}
            >
              Reset filter
            </Button>
          </div>
        )}
      </div>

      {!rentangTerbalik && sales.isPending && <ListSkeleton />}
      {sales.error && (
        <ErrorState
          message={sales.error.message}
          onRetry={() => sales.refetch()}
        />
      )}

      {sales.data && rows.length === 0 && (
        <EmptyState
          icon={Receipt}
          title={
            dari || sampai
              ? "Tidak ada penjualan pada rentang ini"
              : "Belum ada penjualan"
          }
          description={
            dari || sampai
              ? "Coba ubah rentang tanggalnya atau pilih Semua."
              : "Catat penjualan pertamamu dengan tombol Catat di bawah."
          }
          action={
            !(dari || sampai) ? (
              <Button asChild>
                <Link to="/penjualan/baru">
                  <Plus /> Catat penjualan
                </Link>
              </Button>
            ) : undefined
          }
        />
      )}

      {rows.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">
            {sales.hasNextPage
              ? `${rows.length} dari ${count} transaksi dimuat, total `
              : `${count} transaksi, total `}
            <span className="font-medium text-foreground">
              {formatRupiah(total)}
            </span>
            {kata && ` (${shown.length} cocok dengan "${cari.trim()}")`}
          </p>

          {shown.length === 0 && (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              Tidak ada transaksi yang cocok.
              {sales.hasNextPage &&
                " Muat transaksi lain di bawah untuk mencari lebih jauh."}
            </p>
          )}

          {/* HP: kartu per hari, membuka halaman detail transaksi */}
          <div className="flex flex-col gap-4 md:hidden">
            {grup.map((g) => (
              <section key={g.tanggal} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between px-1 text-sm">
                  <h2 className="font-medium">{formatHari(g.tanggal)}</h2>
                  <span className="text-muted-foreground">
                    {formatRupiah(g.total)}
                  </span>
                </div>
                <ul className="flex flex-col gap-2">
                  {g.rows.map((s) => (
                    <li key={s.id}>
                      <Link
                        to={`/penjualan/${s.id}`}
                        className="flex w-full flex-col gap-1 rounded-lg border p-3 hover:bg-accent/50"
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span className="line-clamp-2 min-w-0 text-sm font-medium">
                            {ringkasIsi(s.sale_items)}
                          </span>
                          <span className="shrink-0 font-semibold">
                            {formatRupiah(s.total)}
                          </span>
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatJam(s.created_at)}
                          {s.customers?.nama ? ` · ${s.customers.nama}` : ""}
                          {s.metode_bayar ? ` · ${s.metode_bayar}` : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          {/* Komputer: tabel, baris bisa diklik */}
          {shown.length > 0 && (
            <div className="hidden overflow-x-auto rounded-lg border md:block">
              <table className="w-full text-sm">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2">Jam</th>
                    <th className="px-3 py-2">Isi</th>
                    <th className="px-3 py-2">Pelanggan</th>
                    <th className="px-3 py-2">Bayar</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    {isAdmin && <th className="px-3 py-2" />}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((s) => (
                    <tr
                      key={s.id}
                      className="cursor-pointer border-t hover:bg-accent/50"
                      onClick={() => navigate(`/penjualan/${s.id}`)}
                    >
                      <td className="px-3 py-2">
                        <Link
                          to={`/penjualan/${s.id}`}
                          className="font-medium underline underline-offset-4"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {formatTanggal(s.tanggal)}
                        </Link>
                      </td>
                      <td className="px-3 py-2">{formatJam(s.created_at)}</td>
                      <td className="max-w-xs truncate px-3 py-2">
                        {ringkasIsi(s.sale_items)}
                      </td>
                      <td className="px-3 py-2">{s.customers?.nama ?? "-"}</td>
                      <td className="px-3 py-2">{s.metode_bayar ?? "-"}</td>
                      <td className="px-3 py-2 text-right">
                        {formatRupiah(s.total)}
                      </td>
                      {isAdmin && (
                        <td className="px-3 py-2 text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Hapus penjualan ${formatTanggal(s.tanggal)} ${formatJam(s.created_at)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(s);
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {sales.hasNextPage && (
            <Button
              variant="outline"
              disabled={sales.isFetchingNextPage}
              onClick={() => sales.fetchNextPage()}
            >
              {sales.isFetchingNextPage ? "Memuat..." : "Muat lebih banyak"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
