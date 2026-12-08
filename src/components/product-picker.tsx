import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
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
const MIN_HURUF = 2;

/**
 * Pencarian produk langsung di halaman (tanpa lembar). Tidak ada produk yang ditampilkan
 * sebelum pengguna mengetik. Beberapa kata dicocokkan sekaligus: "bellezza handle" menemukan
 * produk yang memuat kedua kata, di nama maupun brand.
 */
export function ProductPicker({
  autoFocus,
  counts,
  onPick,
  onManual,
}: {
  autoFocus: boolean;
  /** Jumlah per id produk yang sudah dipilih */
  counts: Map<string, number>;
  onPick: (p: PickerProduct) => void;
  onManual: () => void;
}) {
  const [q, setQ] = useState("");
  const [kata, setKata] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Setelah produk dipilih: hasil hilang, kolom cari kosong, siap mengetik barang berikutnya
  const pilih = (p: PickerProduct) => {
    onPick(p);
    setQ("");
    setKata("");
    inputRef.current?.focus();
  };

  useEffect(() => {
    const t = setTimeout(() => setKata(q.trim().toLowerCase()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const aktif = kata.length >= MIN_HURUF;

  const { data, isFetching, isError } = useQuery({
    queryKey: ["products", "picker", kata],
    enabled: aktif,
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

  const hasil = aktif ? data : undefined;
  const rows = hasil?.rows ?? [];
  const count = hasil?.count ?? 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={inputRef}
          type="search"
          aria-label="Cari produk"
          placeholder="Cari nama produk atau brand"
          autoComplete="off"
          autoFocus={autoFocus}
          className="pl-9"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {!aktif && (
        <p className="text-sm text-muted-foreground">
          Ketik minimal {MIN_HURUF} huruf nama produk atau brand.
        </p>
      )}
      {aktif && isError && (
        <p className="text-sm text-destructive">
          Produk gagal dimuat. Coba ketik ulang.
        </p>
      )}
      {aktif && !hasil && !isError && isFetching && (
        <p className="text-sm text-muted-foreground">Mencari...</p>
      )}
      {hasil && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Produk tidak ditemukan. Kalau barangnya memang tidak ada di daftar,
          tambahkan sebagai item di luar daftar produk.
        </p>
      )}
      {hasil && rows.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {count > LIMIT
            ? `${count} produk cocok. Menampilkan ${LIMIT} pertama, tambahkan kata lain untuk mempersempit.`
            : `${count} produk cocok.`}
        </p>
      )}

      {rows.length > 0 && (
        <ul className="flex max-h-80 flex-col divide-y overflow-y-auto rounded-lg border">
          {rows.map((p) => {
            const n = counts.get(p.id) ?? 0;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => pilih(p)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-accent/50"
                >
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm">{p.nama}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                      {p.brand && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-foreground">
                          {p.brand}
                        </span>
                      )}
                      <span>{formatRupiah(p.harga)}</span>
                    </span>
                  </span>
                  {n > 0 ? (
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
                      ×{n}
                    </span>
                  ) : (
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full border">
                      <Plus className="size-4" />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Button
        type="button"
        variant="outline"
        className="w-full border-dashed border-muted-foreground/40"
        onClick={onManual}
      >
        <Plus /> Tambah item di luar daftar produk
      </Button>
    </div>
  );
}
