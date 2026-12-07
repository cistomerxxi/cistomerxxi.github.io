import { Link, useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Receipt, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useDialogs } from "@/components/dialogs";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import {
  formatJam,
  formatRupiah,
  formatTanggal,
  namaPelanggan,
} from "@/lib/format";

type Detail = {
  id: string;
  tanggal: string;
  created_at: string;
  total: number;
  metode_bayar: string | null;
  catatan: string | null;
  customers: { nama: string; kontak: string | null } | null;
  sale_items: {
    id: string;
    nama_produk: string;
    qty: number;
    harga_satuan: number;
    subtotal: number;
  }[];
};

const rupiahTeks = (n: number) => formatRupiah(n).replace(/\u00a0/g, " ");

function ringkasan(d: Detail) {
  const baris = [`Penjualan ${formatTanggal(d.tanggal)}, ${formatJam(d.created_at)}`];
  if (d.customers) baris.push(`Pelanggan: ${d.customers.nama}`);
  baris.push("");
  for (const i of d.sale_items) {
    baris.push(
      `- ${i.nama_produk}: ${Number(i.qty)} x ${rupiahTeks(Number(i.harga_satuan))} = ${rupiahTeks(Number(i.subtotal))}`,
    );
  }
  baris.push("");
  baris.push(`Total: ${rupiahTeks(Number(d.total))}`);
  if (d.metode_bayar) baris.push(`Bayar: ${d.metode_bayar}`);
  return baris.join("\n");
}

export default function SaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { confirm } = useDialogs();
  const qc = useQueryClient();

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["sales", "detail", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select(
          "id, tanggal, created_at, total, metode_bayar, catatan, customers(nama, kontak), sale_items(id, nama_produk, qty, harga_satuan, subtotal)",
        )
        .eq("id", id!)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Detail | null;
    },
  });

  const remove = useMutation<void, Error, string>({
    mutationFn: async (saleId) => {
      const { error } = await supabase.from("sales").delete().eq("id", saleId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Penjualan dihapus");
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      navigate("/penjualan", { replace: true });
    },
    onError: (e) => toast.error(friendlyError(e.message)),
  });

  const onDelete = async (d: Detail) => {
    const ok = await confirm({
      title: "Hapus transaksi?",
      message: `Penjualan ${namaPelanggan(d.customers?.nama)} pada ${formatTanggal(d.tanggal)} (${formatRupiah(d.total)}) akan dihapus dan tidak bisa dikembalikan.`,
      confirmLabel: "Hapus",
      destructive: true,
    });
    if (ok) remove.mutate(d.id);
  };

  const onShare = async (d: Detail) => {
    const text = ringkasan(d);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({
          title: `Penjualan ${formatTanggal(d.tanggal)}`,
          text,
        });
      } else {
        await navigator.clipboard.writeText(text);
        toast.success("Ringkasan disalin");
      }
    } catch (e) {
      // Pengguna menutup menu bagikan: bukan kesalahan
      if (e instanceof DOMException && e.name === "AbortError") return;
      toast.error("Tidak bisa membagikan ringkasan");
    }
  };

  const idTidakValid = Boolean(error && /uuid/i.test(error.message));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon">
          <Link to="/penjualan" aria-label="Kembali ke daftar penjualan">
            <ArrowLeft />
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">Detail penjualan</h1>
      </div>

      {isPending && <ListSkeleton rows={3} />}
      {error && !idTidakValid && (
        <ErrorState message={error.message} onRetry={() => refetch()} />
      )}

      {(idTidakValid || (!isPending && !error && !data)) && (
        <EmptyState
          icon={Receipt}
          title="Transaksi tidak ditemukan"
          description="Transaksi ini mungkin sudah dihapus."
          action={
            <Button asChild>
              <Link to="/penjualan">Ke daftar penjualan</Link>
            </Button>
          }
        />
      )}

      {data && (
        <>
          <section className="flex flex-col gap-2 rounded-lg border p-4">
            <p className="text-lg font-semibold">
              {formatTanggal(data.tanggal)} · {formatJam(data.created_at)}
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Pelanggan</dt>
              <dd>
                {data.customers
                  ? data.customers.kontak
                    ? `${data.customers.nama} (${data.customers.kontak})`
                    : data.customers.nama
                  : "-"}
              </dd>
              <dt className="text-muted-foreground">Metode bayar</dt>
              <dd>{data.metode_bayar ?? "-"}</dd>
              {data.catatan && (
                <>
                  <dt className="text-muted-foreground">Catatan</dt>
                  <dd>{data.catatan}</dd>
                </>
              )}
            </dl>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">Item</h2>
            <ul className="flex flex-col divide-y rounded-lg border">
              {data.sale_items.map((i) => (
                <li
                  key={i.id}
                  className="flex items-start justify-between gap-3 p-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{i.nama_produk}</p>
                    <p className="text-muted-foreground">
                      {Number(i.qty)} × {formatRupiah(i.harga_satuan)}
                    </p>
                  </div>
                  <p className="shrink-0 font-medium">
                    {formatRupiah(i.subtotal)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between rounded-lg bg-muted p-4">
              <span className="font-medium">Total</span>
              <span className="text-xl font-bold">{formatRupiah(data.total)}</span>
            </div>
          </section>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => onShare(data)}>
              <Share2 /> Bagikan
            </Button>
            {isAdmin && (
              <Button
                variant="outline"
                className="text-destructive"
                disabled={remove.isPending}
                onClick={() => onDelete(data)}
              >
                <Trash2 /> Hapus
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
