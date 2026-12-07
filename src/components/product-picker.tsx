import { useEffect, useRef, useState } from "react";
import { Pencil, Search } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatRupiah } from "@/lib/format";
import { SEARCH_LIMIT, useProductSearch } from "@/lib/product-search";
import { friendlyError } from "@/lib/errors";

export type PickerProduct = { id: string; nama: string; harga: number };

/**
 * Pemilih produk. Produk tidak dimuat semuanya: daftar hanya muncul sebagai saran
 * setelah kamu mengetik, dengan kata awal didahulukan ("02 60" juga menemukan "02-60").
 * Produk yang diketuk langsung masuk ke penjualan, lembar tetap terbuka supaya
 * beberapa produk bisa ditambah berturut-turut.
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
  const inputRef = useRef<HTMLInputElement>(null);
  const { hits, loading, error, refetch } = useProductSearch(q, true);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [open]);

  const close = () => {
    setQ("");
    onClose();
  };

  const kosong = q.trim() === "";

  return (
    <Sheet open={open} onClose={close} title="Pilih produk">
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            type="search"
            aria-label="Cari produk"
            placeholder="Ketik nama, brand, atau kode produk"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <div className="max-h-[50vh] overflow-y-auto" aria-live="polite">
          {kosong && (
            <p className="p-3 text-sm text-muted-foreground">
              Ketik nama, brand, atau kode produk untuk melihat saran. Spasi,
              strip, dan titik tidak masalah: mengetik "02 60" juga menemukan
              "02-60".
            </p>
          )}

          {!kosong && loading && !hits && (
            <p className="p-3 text-sm text-muted-foreground">Mencari...</p>
          )}

          {!kosong && error && (
            <div className="flex flex-col items-start gap-2 p-3">
              <p className="text-sm text-destructive">
                {friendlyError(error.message)}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
                Coba lagi
              </Button>
            </div>
          )}

          {!kosong && hits && hits.length === 0 && !loading && !error && (
            <p className="p-3 text-sm text-muted-foreground">
              Produk tidak ditemukan. Coba ketik sebagian saja, atau pakai
              "Produk lain" di bawah.
            </p>
          )}

          {!kosong && hits && hits.length > 0 && (
            <ul className={loading ? "flex flex-col opacity-60" : "flex flex-col"}>
              {hits.map((p) => {
                const n = counts.get(p.id) ?? 0;
                const tampilBrand =
                  p.brand && !p.nama.toLowerCase().startsWith(p.brand.toLowerCase());
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => onPick(p)}
                      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-accent"
                    >
                      <span className="min-w-0">
                        <span className="block text-base leading-snug">
                          {p.nama}
                        </span>
                        <span className="block text-sm text-muted-foreground">
                          {formatRupiah(p.harga)}
                          {tampilBrand ? ` · ${p.brand}` : ""}
                          {p.sku ? ` · ${p.sku}` : ""}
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
          )}

          {!kosong && hits && hits.length >= SEARCH_LIMIT && (
            <p className="p-3 text-xs text-muted-foreground">
              Menampilkan {SEARCH_LIMIT} saran teratas. Ketik lebih lengkap untuk
              mempersempit.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setQ("");
              onManual();
            }}
          >
            <Pencil /> Produk lain (ketik manual)
          </Button>
          <Button type="button" onClick={close}>
            Selesai
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
