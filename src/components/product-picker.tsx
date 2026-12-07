import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Pencil, Search } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { formatRupiah } from "@/lib/format";

export type PickerProduct = {
  id: string;
  nama: string;
  brand: string | null;
  harga: number;
};

// Daftar produk bisa ribuan, jadi dicari di database dan hanya sebagian yang ditampilkan
const LIMIT = 50;

/**
 * Pencarian produk lewat nama atau brand. Beberapa kata dicocokkan sekaligus
 * ("bellezza handle" menemukan produk yang memuat kedua kata). Produk yang diketuk
 * langsung masuk ke penjualan, lembar tetap terbuka untuk menambah produk lain.
 */
export function ProductPicker({
  open,
  onClose,
  counts,
  onPick,
  onManual,
}: {
  open: boolean;
  onClose: () => void;
  /** Jumlah per id produk yang sudah ada di penjualan */
  counts: Map<string, number>;
  onPick: (p: PickerProduct) => void;
  onManual: () => void;
}) {
  const [q, setQ] = useState("");
  const [kata, setKata] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setKata(q.trim().toLowerCase()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const { data, isPending, isError } = useQuery({
    queryKey: ["products", "picker", kata],
    enabled: open,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase
        .from("products")
        .select("id, nama, brand, harga", { count: "exact" })
        .eq("aktif", true)
        .order("nama")
        .limit(LIMIT);
      for (const term of kata.split(/\s+/).filter(Boolean)) {
        query = query.ilike("cari", `%${term}%`);
      }
      const { data, error, count } = await query;
      if (error) throw error;
      return {
        rows: (data ?? []) as PickerProduct[],
        count: count ?? 0,
      };
    },
  });

  const close = () => {
    setQ("");
    setKata("");
    onClose();
  };

  const rows = data?.rows ?? [];
  const count = data?.count ?? 0;

  return (
    <Sheet open={open} onClose={close} title="Pilih produk">
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Cari produk"
            placeholder="Cari nama produk atau brand"
            autoComplete="off"
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        {data && (
          <p className="text-xs text-muted-foreground">
            {kata
              ? count > LIMIT
                ? `${count} produk cocok. Menampilkan ${LIMIT} pertama, tambahkan kata lain untuk mempersempit.`
                : `${count} produk cocok.`
              : `Ketik nama atau brand untuk mencari di semua ${count} produk.`}
          </p>
        )}

        <div className="max-h-[50vh] overflow-y-auto">
          {isPending && (
            <p className="p-3 text-sm text-muted-foreground">Memuat produk...</p>
          )}
          {isError && (
            <p className="p-3 text-sm text-destructive">
              Produk gagal dimuat. Tutup lalu buka lagi untuk mencoba ulang.
            </p>
          )}
          {data && rows.length === 0 && (
            <p className="p-3 text-sm text-muted-foreground">
              {kata ? "Produk tidak ditemukan." : "Belum ada produk aktif."}
            </p>
          )}
          <ul className="flex flex-col">
            {rows.map((p) => {
              const n = counts.get(p.id) ?? 0;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onPick(p)}
                    className="flex min-h-14 w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-accent"
                  >
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-base">{p.nama}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                        {p.brand && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-foreground">
                            {p.brand}
                          </span>
                        )}
                        <span>{formatRupiah(p.harga)}</span>
                      </span>
                    </span>
                    {n > 0 && (
                      <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                        ×{n}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex flex-col gap-2 border-t pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              close();
              onManual();
            }}
          >
            <Pencil /> Item di luar daftar produk
          </Button>
          <Button type="button" onClick={close}>
            Selesai
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
