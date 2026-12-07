import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Share2,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ProductPicker, type PickerProduct } from "@/components/product-picker";
import { useDialogs } from "@/components/dialogs";
import { supabase } from "@/lib/supabase";
import { friendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { formatRupiah, formatTanggal, toDateString } from "@/lib/format";

const METODE_BAYAR = ["Tunai", "Transfer", "QRIS", "Lainnya"] as const;

const itemSchema = z.object({
  product_id: z.string(),
  nama_produk: z.string().trim().min(1, "Nama item wajib diisi"),
  // Hanya untuk ditampilkan di keranjang, tidak ikut disimpan
  brand: z.string(),
  qty: z
    .number({ invalid_type_error: "Jumlah harus berupa angka" })
    .positive("Jumlah harus lebih dari 0"),
  harga_satuan: z
    .number({ invalid_type_error: "Harga harus berupa angka" })
    .min(0, "Harga tidak boleh negatif"),
});

const schema = z.object({
  tanggal: z.string().min(1, "Tanggal wajib diisi"),
  pelanggan: z.string().trim(),
  metode_bayar: z.string(),
  catatan: z.string().trim(),
  items: z.array(itemSchema).min(1, "Minimal satu item"),
});
type FormValues = z.infer<typeof schema>;

type SaveVars = { v: FormValues; total: number; diterima: number };

type Selesai = {
  id: string;
  total: number;
  metode: string;
  kembalian: number | null;
  struk: string;
};

const emptyManualItem = {
  product_id: "",
  nama_produk: "",
  brand: "",
  qty: 1,
  harga_satuan: 0,
};

const rupiahTeks = (n: number) => formatRupiah(n).replace(/\u00a0/g, " ");

/** Pecahan uang yang lazim dibayarkan, di atas total (maksimal tiga) */
function pecahanUang(total: number) {
  const hasil = new Set<number>();
  for (const unit of [10000, 20000, 50000, 100000]) {
    const v = Math.ceil(total / unit) * unit;
    if (v > total) hasil.add(v);
  }
  return [...hasil].slice(0, 3);
}

function buatStruk(v: FormValues, total: number) {
  const baris = [`Penjualan ${formatTanggal(v.tanggal)}`];
  if (v.pelanggan) baris.push(`Pelanggan: ${v.pelanggan}`);
  baris.push("");
  for (const i of v.items) {
    baris.push(
      `- ${i.nama_produk}: ${i.qty} x ${rupiahTeks(i.harga_satuan)} = ${rupiahTeks(i.qty * i.harga_satuan)}`,
    );
  }
  baris.push("");
  baris.push(`Total: ${rupiahTeks(total)}`);
  baris.push(`Bayar: ${v.metode_bayar}`);
  return baris.join("\n");
}

export default function NewSalePage() {
  const qc = useQueryClient();
  const { confirm } = useDialogs();
  const [step, setStep] = useState<"pilih" | "bayar">("pilih");
  const [selesai, setSelesai] = useState<Selesai | null>(null);
  const [editHarga, setEditHarga] = useState<Record<string, boolean>>({});
  const [lainnya, setLainnya] = useState(false);
  const [diterima, setDiterima] = useState(0);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      tanggal: toDateString(),
      pelanggan: "",
      metode_bayar: "Tunai",
      catatan: "",
      items: [],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const items = useWatch({ control, name: "items" }) ?? [];
  const metode = useWatch({ control, name: "metode_bayar" });

  const total = items.reduce(
    (sum, i) => sum + (Number(i?.qty) || 0) * (Number(i?.harga_satuan) || 0),
    0,
  );
  const kembalian = diterima - total;

  const counts = new Map<string, number>();
  for (const i of items) {
    if (i?.product_id) {
      counts.set(
        i.product_id,
        (counts.get(i.product_id) ?? 0) + (Number(i.qty) || 0),
      );
    }
  }

  // Saran nama pelanggan saat mengetik (daftar bawaan browser)
  const { data: customers } = useQuery({
    queryKey: ["customers", "nama"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customers")
        .select("nama")
        .order("nama");
      if (error) throw error;
      return (data ?? []) as { nama: string }[];
    },
  });

  const save = useMutation<string, Error, SaveVars>({
    mutationFn: async ({ v }) => {
      const { data, error } = await supabase.rpc("create_sale", {
        p_tanggal: v.tanggal,
        p_pelanggan: v.pelanggan,
        p_metode_bayar: v.metode_bayar,
        p_catatan: v.catatan,
        p_items: v.items.map((i) => ({
          product_id: i.product_id,
          nama_produk: i.nama_produk,
          qty: i.qty,
          harga_satuan: i.harga_satuan,
        })),
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (id, vars) => {
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      setSelesai({
        id,
        total: vars.total,
        metode: vars.v.metode_bayar,
        kembalian:
          vars.v.metode_bayar === "Tunai" &&
          vars.diterima > 0 &&
          vars.diterima >= vars.total
            ? vars.diterima - vars.total
            : null,
        struk: buatStruk(vars.v, vars.total),
      });
    },
    onError: (e) => toast.error(friendlyError(e.message)),
  });

  // Peringatan bawaan browser kalau tab ditutup saat keranjang belum disimpan
  useEffect(() => {
    if (!isDirty || selesai) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty, selesai]);

  // Pindah langkah: mulai dari atas halaman
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step, selesai]);

  // Keranjang kosong: kembali ke pemilihan barang
  useEffect(() => {
    if (step === "bayar" && fields.length === 0) setStep("pilih");
  }, [step, fields.length]);

  const addProduct = (p: PickerProduct) => {
    const idx = items.findIndex((i) => i?.product_id === p.id);
    if (idx >= 0) {
      const cur = Number(items[idx]?.qty) || 0;
      setValue(`items.${idx}.qty`, Math.round((cur + 1) * 1000) / 1000, {
        shouldDirty: true,
      });
    } else {
      append({
        product_id: p.id,
        nama_produk: p.nama,
        brand: p.brand ?? "",
        qty: 1,
        harga_satuan: Number(p.harga) || 0,
      });
    }
  };

  const addManual = () => {
    append({ ...emptyManualItem });
    setStep("bayar");
  };

  const kosongkan = async () => {
    const ok = await confirm({
      title: "Kosongkan keranjang?",
      message: "Semua item di keranjang akan dihapus.",
      confirmLabel: "Kosongkan",
      destructive: true,
    });
    if (!ok) return;
    remove();
    setDiterima(0);
    setEditHarga({});
    setStep("pilih");
  };

  const catatLagi = () => {
    reset({
      tanggal: toDateString(),
      pelanggan: "",
      metode_bayar: "Tunai",
      catatan: "",
      items: [],
    });
    setDiterima(0);
    setEditHarga({});
    setLainnya(false);
    setSelesai(null);
    setStep("pilih");
    save.reset();
  };

  const bagikanStruk = async () => {
    if (!selesai) return;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "Struk penjualan", text: selesai.struk });
      } else {
        await navigator.clipboard.writeText(selesai.struk);
        toast.success("Struk disalin");
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      toast.error("Struk tidak bisa dibagikan");
    }
  };

  const lainnyaTerbuka = lainnya || Boolean(errors.tanggal);
  const jumlahItem = fields.length;

  // Layar setelah penjualan tersimpan
  if (selesai) {
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center gap-5 pt-6 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          <Check className="size-7" />
        </div>
        <div>
          <h1 className="text-xl font-bold">Penjualan tersimpan</h1>
          <p className="mt-1 text-3xl font-bold tabular-nums">
            {formatRupiah(selesai.total)}
          </p>
          <p className="text-sm text-muted-foreground">{selesai.metode}</p>
        </div>
        {selesai.kembalian !== null && (
          <div className="flex w-full items-center justify-between rounded-lg bg-muted p-4">
            <span>Kembalian</span>
            <span className="text-lg font-bold">
              {formatRupiah(selesai.kembalian)}
            </span>
          </div>
        )}
        <div className="flex w-full flex-col gap-2">
          <Button size="lg" onClick={catatLagi}>
            Catat lagi
          </Button>
          <Button variant="outline" onClick={bagikanStruk}>
            <Share2 /> Bagikan struk
          </Button>
          <Button asChild variant="ghost">
            <Link to={`/penjualan/${selesai.id}`}>Lihat rincian</Link>
          </Button>
        </div>
      </div>
    );
  }

  // Langkah 1: cari dan pilih barang
  if (step === "pilih") {
    return (
      <div className="flex flex-col gap-4 pb-20 md:pb-0">
        <h1 className="text-2xl font-bold">Pilih barang</h1>
        <ProductPicker
          autoFocus={jumlahItem === 0}
          counts={counts}
          onPick={addProduct}
          onManual={addManual}
        />

        {jumlahItem > 0 && (
          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex items-center gap-3 border-t bg-background px-4 py-3 md:static md:rounded-lg md:border">
            <ShoppingCart className="size-5 shrink-0" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">{jumlahItem} item</p>
              <p className="truncate text-base font-bold">{formatRupiah(total)}</p>
            </div>
            <Button size="lg" onClick={() => setStep("bayar")}>
              Lihat keranjang
            </Button>
          </div>
        )}
      </div>
    );
  }

  // Langkah 2: keranjang dan pembayaran
  return (
    <div className="flex flex-col gap-4 pb-20 md:pb-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Kembali memilih barang"
            onClick={() => setStep("pilih")}
          >
            <ArrowLeft />
          </Button>
          <h1 className="text-xl font-bold">Keranjang dan bayar</h1>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={kosongkan}>
          Kosongkan
        </Button>
      </div>

      <form
        onSubmit={handleSubmit((v) => save.mutate({ v, total, diterima }))}
        className="flex flex-col gap-5"
      >
        <ul className="flex flex-col divide-y rounded-lg border px-3">
          {fields.map((field, index) => {
            const item = items[index];
            const itemErrors = errors.items?.[index];
            const manual = !item?.product_id;
            const hargaTerbuka = manual || Boolean(editHarga[field.id]);
            const subtotal =
              (Number(item?.qty) || 0) * (Number(item?.harga_satuan) || 0);

            return (
              <li key={field.id} className="flex flex-col gap-2 py-3">
                <input
                  type="hidden"
                  {...register(`items.${index}.product_id`)}
                />
                <input type="hidden" {...register(`items.${index}.brand`)} />

                <div className="flex items-start justify-between gap-2">
                  {manual ? (
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <label
                        htmlFor={`nama-${index}`}
                        className="text-xs text-muted-foreground"
                      >
                        Nama item (di luar daftar produk)
                      </label>
                      <Input
                        id={`nama-${index}`}
                        autoFocus={!item?.nama_produk}
                        placeholder="Ketik nama item"
                        {...register(`items.${index}.nama_produk`)}
                      />
                      {itemErrors?.nama_produk && (
                        <p className="text-sm text-destructive">
                          {itemErrors.nama_produk.message}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium">
                        {item?.nama_produk}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item?.brand ? `${item.brand} · ` : ""}
                        {formatRupiah(item?.harga_satuan ?? 0)}
                        {" · "}
                        <button
                          type="button"
                          className="underline underline-offset-2"
                          onClick={() =>
                            setEditHarga((s) => ({
                              ...s,
                              [field.id]: !s[field.id],
                            }))
                          }
                        >
                          {hargaTerbuka ? "tutup" : "ubah harga"}
                        </button>
                      </p>
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus ${item?.nama_produk || "item"}`}
                    onClick={() => remove(index)}
                  >
                    <Trash2 />
                  </Button>
                </div>

                {hargaTerbuka && (
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor={`harga-${index}`}
                      className="text-xs text-muted-foreground"
                    >
                      Harga satuan
                    </label>
                    <Controller
                      control={control}
                      name={`items.${index}.harga_satuan`}
                      render={({ field: f }) => (
                        <CurrencyInput
                          id={`harga-${index}`}
                          value={f.value ?? 0}
                          onValueChange={f.onChange}
                          onBlur={f.onBlur}
                        />
                      )}
                    />
                    {itemErrors?.harga_satuan && (
                      <p className="text-sm text-destructive">
                        {itemErrors.harga_satuan.message}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  <Controller
                    control={control}
                    name={`items.${index}.qty`}
                    render={({ field: f }) => (
                      <QuantityStepper
                        className="w-40"
                        aria-label={`Jumlah ${item?.nama_produk || "item"}`}
                        value={f.value}
                        onValueChange={f.onChange}
                        onBlur={f.onBlur}
                      />
                    )}
                  />
                  <span className="font-medium tabular-nums">
                    {formatRupiah(subtotal)}
                  </span>
                </div>
                {itemErrors?.qty && (
                  <p className="text-sm text-destructive">
                    {itemErrors.qty.message}
                  </p>
                )}
              </li>
            );
          })}
        </ul>

        <div className="flex items-baseline justify-between">
          <span className="text-sm text-muted-foreground">Total</span>
          <span className="text-2xl font-bold tabular-nums">
            {formatRupiah(total)}
          </span>
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">Pembayaran</h2>

          <Controller
            control={control}
            name="metode_bayar"
            render={({ field }) => (
              <ToggleGroup
                type="single"
                aria-label="Metode bayar"
                value={field.value}
                onValueChange={(v) => {
                  if (v) field.onChange(v);
                }}
              >
                {METODE_BAYAR.map((m) => (
                  <ToggleGroupItem key={m} value={m}>
                    {m}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          />

          {metode === "Tunai" && total > 0 && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="diterima" className="text-sm font-medium">
                  Uang diterima
                </label>
                <CurrencyInput
                  id="diterima"
                  value={diterima}
                  onValueChange={setDiterima}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDiterima(total)}
                >
                  Uang pas
                </Button>
                {pecahanUang(total).map((n) => (
                  <Button
                    key={n}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDiterima(n)}
                  >
                    {formatRupiah(n).replace(/^Rp\s?/, "")}
                  </Button>
                ))}
              </div>
              {diterima > 0 && (
                <div
                  className={cn(
                    "flex items-center justify-between rounded-lg p-3 text-sm",
                    kembalian >= 0
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                      : "bg-destructive/10 text-destructive",
                  )}
                >
                  <span>{kembalian >= 0 ? "Kembalian" : "Kurang"}</span>
                  <span className="font-semibold">
                    {formatRupiah(Math.abs(kembalian))}
                  </span>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <button
            type="button"
            className="flex items-center justify-between border-t pt-3 text-left text-sm text-muted-foreground"
            onClick={() => setLainnya((v) => !v)}
            aria-expanded={lainnyaTerbuka}
          >
            <span>Pelanggan, tanggal, dan catatan (opsional)</span>
            <ChevronDown
              className={cn("size-4 transition-transform", lainnyaTerbuka && "rotate-180")}
            />
          </button>

          {lainnyaTerbuka && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pelanggan" className="text-sm font-medium">
                  Pelanggan
                </label>
                <Input
                  id="pelanggan"
                  list="daftar-pelanggan"
                  autoComplete="off"
                  {...register("pelanggan")}
                />
                <datalist id="daftar-pelanggan">
                  {customers?.map((c) => (
                    <option key={c.nama} value={c.nama} />
                  ))}
                </datalist>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="tanggal" className="text-sm font-medium">
                  Tanggal penjualan
                </label>
                <Input id="tanggal" type="date" {...register("tanggal")} />
                {errors.tanggal && (
                  <p className="text-sm text-destructive">
                    {errors.tanggal.message}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="catatan" className="text-sm font-medium">
                  Catatan
                </label>
                <Input id="catatan" {...register("catatan")} />
              </div>
            </div>
          )}
        </section>

        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t bg-background px-4 py-3 md:static md:border-0 md:bg-transparent md:p-0">
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={save.isPending || fields.length === 0}
          >
            {save.isPending
              ? "Menyimpan..."
              : `Simpan penjualan · ${formatRupiah(total)}`}
          </Button>
        </div>
      </form>
    </div>
  );
}
