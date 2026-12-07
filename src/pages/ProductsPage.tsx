import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Package, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { useDialogs } from "@/components/dialogs";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { formatRupiah } from "@/lib/format";
import { SEARCH_LIMIT, useProductSearch } from "@/lib/product-search";

type Product = {
  id: string;
  nama: string;
  brand: string | null;
  harga: number;
  aktif: boolean;
};

const schema = z.object({
  nama: z.string().trim().min(1, "Nama wajib diisi"),
  brand: z.string().trim(),
  harga: z
    .number({ invalid_type_error: "Harga harus berupa angka" })
    .min(0, "Harga tidak boleh negatif"),
  aktif: z.boolean(),
});
type FormValues = z.infer<typeof schema>;

const emptyForm: FormValues = { nama: "", brand: "", harga: 0, aktif: true };

const TERBARU_LIMIT = 20;

export default function ProductsPage() {
  const { isAdmin } = useAuth();
  const { confirm } = useDialogs();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [cari, setCari] = useState("");

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyForm,
  });

  // Produk tidak dimuat semuanya (ribuan). Tanpa ketikan: 20 produk terbaru.
  // Dengan ketikan: hasil pencarian di database, termasuk produk nonaktif.
  const kosong = cari.trim() === "";
  const search = useProductSearch(cari, false);

  const recent = useQuery({
    queryKey: ["products", "terbaru"],
    enabled: kosong,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, nama, brand, harga, aktif")
        .order("created_at", { ascending: false })
        .limit(TERBARU_LIMIT);
      if (error) throw error;
      return data as Product[];
    },
  });

  const jumlah = useQuery({
    queryKey: ["products", "jumlah"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("products")
        .select("id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });

  const products: Product[] | undefined = kosong ? recent.data : search.hits;
  const isPending = kosong
    ? recent.isPending
    : search.hits === undefined && !search.error;
  const error = kosong ? recent.error : search.error;
  const refetch = kosong ? recent.refetch : search.refetch;

  const closeForm = () => {
    setShowForm(false);
    setEditing(null);
    reset(emptyForm);
  };

  const save = useMutation<void, Error, FormValues>({
    mutationFn: async (v) => {
      const payload = {
        nama: v.nama,
        brand: v.brand || null,
        harga: v.harga,
        aktif: v.aktif,
      };
      const { error } = editing
        ? await supabase.from("products").update(payload).eq("id", editing.id)
        : await supabase.from("products").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(editing ? "Produk diperbarui" : "Produk ditambahkan");
      qc.invalidateQueries({ queryKey: ["products"] });
      closeForm();
    },
    onError: (e) =>
      toast.error(
        e.message.includes("products_nama_brand_key")
          ? "Produk dengan nama dan brand yang sama sudah ada"
          : friendlyError(e.message),
      ),
  });

  const remove = useMutation<void, Error, string>({
    mutationFn: async (id) => {
      const { error } = await supabase.from("products").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Produk dihapus");
      qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e) => toast.error(friendlyError(e.message)),
  });

  const openNew = () => {
    setEditing(null);
    reset(emptyForm);
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    reset({
      nama: p.nama,
      brand: p.brand ?? "",
      harga: Number(p.harga) || 0,
      aktif: p.aktif,
    });
    setShowForm(true);
  };

  const onDelete = async (p: Product) => {
    const ok = await confirm({
      title: "Hapus produk?",
      message: `"${p.nama}" akan dihapus. Riwayat penjualan yang sudah tercatat tetap tersimpan.`,
      confirmLabel: "Hapus",
      destructive: true,
    });
    if (ok) remove.mutate(p.id);
  };

  const totalProduk = jumlah.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Produk</h1>
        {isAdmin && !showForm && (
          <Button onClick={openNew}>
            <Plus /> Tambah produk
          </Button>
        )}
      </div>

      {!isAdmin && (
        <p className="text-sm text-muted-foreground">
          Hanya admin yang dapat menambah, mengubah, atau menghapus produk.
        </p>
      )}

      {isAdmin && showForm && (
        <form
          onSubmit={handleSubmit((v) => save.mutate(v))}
          className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2"
        >
          <h2 className="font-semibold sm:col-span-2">
            {editing ? "Ubah produk" : "Produk baru"}
          </h2>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="nama" className="text-sm font-medium">
              Nama
            </label>
            <Input id="nama" autoFocus {...register("nama")} />
            {errors.nama && (
              <p className="text-sm text-destructive">{errors.nama.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="brand" className="text-sm font-medium">
              Brand (opsional)
            </label>
            <Input id="brand" {...register("brand")} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="harga" className="text-sm font-medium">
              Harga
            </label>
            <Controller
              control={control}
              name="harga"
              render={({ field }) => (
                <CurrencyInput
                  id="harga"
                  value={field.value ?? 0}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            />
            {errors.harga && (
              <p className="text-sm text-destructive">{errors.harga.message}</p>
            )}
          </div>

          <label className="flex min-h-11 items-center gap-3 text-sm sm:self-end">
            <input type="checkbox" className="size-5" {...register("aktif")} />
            Produk aktif
          </label>

          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Menyimpan..." : "Simpan"}
            </Button>
            <Button type="button" variant="outline" onClick={closeForm}>
              Batal
            </Button>
          </div>
        </form>
      )}

      {totalProduk !== 0 && (
        <div className="flex flex-col gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Cari produk"
              placeholder="Cari nama, brand, atau kode produk"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="pl-9"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {kosong
              ? totalProduk !== undefined
                ? `Total ${totalProduk.toLocaleString("id-ID")} produk. Menampilkan ${TERBARU_LIMIT} yang terbaru; ketik untuk mencari yang lain. Spasi dan strip tidak masalah ("02 60" menemukan "02-60").`
                : "Ketik untuk mencari produk."
              : products
                ? products.length >= SEARCH_LIMIT
                  ? `Menampilkan ${SEARCH_LIMIT} hasil teratas. Ketik lebih lengkap untuk mempersempit.`
                  : `${products.length} hasil`
                : ""}
          </p>
        </div>
      )}

      {isPending && <ListSkeleton />}
      {error && <ErrorState message={error.message} onRetry={() => refetch()} />}

      {kosong && totalProduk === 0 && (
        <EmptyState
          icon={Package}
          title="Belum ada produk"
          description={
            isAdmin
              ? "Tambahkan produk satu per satu, atau impor daftar produk dari Excel lewat menu Impor."
              : "Minta admin untuk menambahkan produk."
          }
          action={
            isAdmin && !showForm ? (
              <Button onClick={openNew}>
                <Plus /> Tambah produk
              </Button>
            ) : undefined
          }
        />
      )}

      {!kosong && products && products.length === 0 && !search.loading && (
        <p className="text-sm text-muted-foreground">
          Produk tidak ditemukan. Coba ketik sebagian saja.
        </p>
      )}

      {products && products.length > 0 && (
        <div
          className={
            !kosong && search.loading
              ? "overflow-x-auto rounded-lg border opacity-60"
              : "overflow-x-auto rounded-lg border"
          }
        >
          <table className="w-full text-sm">
            <thead className="bg-muted text-left">
              <tr>
                <th className="px-3 py-2">Nama</th>
                <th className="px-3 py-2">Brand</th>
                <th className="px-3 py-2 text-right">Harga</th>
                <th className="px-3 py-2">Status</th>
                {isAdmin && <th className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="px-3 py-2">{p.nama}</td>
                  <td className="px-3 py-2">{p.brand ?? "-"}</td>
                  <td className="px-3 py-2 text-right">
                    {formatRupiah(p.harga)}
                  </td>
                  <td className="px-3 py-2">{p.aktif ? "Aktif" : "Nonaktif"}</td>
                  {isAdmin && (
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Ubah ${p.nama}`}
                          onClick={() => openEdit(p)}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Hapus ${p.nama}`}
                          onClick={() => onDelete(p)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
