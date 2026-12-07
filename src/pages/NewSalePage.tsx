import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, ShoppingCart, Trash2 } from "lucide-react";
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
import {
  formatRupiah,
  formatTanggal,
  generateNomorTransaksi,
  toDateString,
} from "@/lib/format";

const METODE_BAYAR = ["Tunai", "Transfer", "QRIS", "Lainnya"] as const;

const itemSchema = z.object({
  product_id: z.string(),
  nama_produk: z.string().trim().min(1, "Nama produk wajib diisi"),
  qty: z
    .number({ invalid_type_error: "Qty harus berupa angka" })
    .positive("Qty harus lebih dari 0"),
  harga_satuan: z
    .number({ invalid_type_error: "Harga harus berupa angka" })
    .min(0, "Harga tidak boleh negatif"),
});

const schema = z.object({
  nomor_transaksi: z.string().trim().min(1, "Nomor transaksi wajib diisi"),
  tanggal: z.string().min(1, "Tanggal wajib diisi"),
  pelanggan: z.string().trim(),
  metode_bayar: z.string(),
  catatan: z.string().trim(),
  items: z.array(itemSchema).min(1, "Minimal satu item"),
});
type FormValues = z.infer<typeof schema>;

const emptyManualItem = {
  product_id: "",
  nama_produk: "",
  qty: 1,
  harga_satuan: 0,
};

export default function NewSalePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { confirm } = useDialogs();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [ubahDetail, setUbahDetail] = useState(false);
  const [diterima, setDiterima] = useState(0);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      nomor_transaksi: generateNomorTransaksi(),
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
  const [nomor, tanggal] = useWatch({
    control,
    name: ["nomor_transaksi", "tanggal"],
  });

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

  const save = useMutation<string, Error, FormValues>({
    mutationFn: async (v) => {
      const { data, error } = await supabase.rpc("create_sale", {
        p_nomor_transaksi: v.nomor_transaksi,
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
    onSuccess: () => {
      toast.success("Penjualan tersimpan");
      qc.invalidateQueries({ queryKey: ["sales"] });
      navigate("/penjualan");
    },
    onError: (e) =>
      toast.error(
        e.message.includes("sales_nomor_transaksi_key")
          ? "Nomor transaksi sudah dipakai"
          : friendlyError(e.message),
      ),
  });

  // Peringatan bawaan browser kalau tab ditutup saat isian belum disimpan
  useEffect(() => {
    if (!isDirty || save.isSuccess) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty, save.isSuccess]);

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
        qty: 1,
        harga_satuan: Number(p.harga) || 0,
      });
    }
  };

  const addManual = () => {
    append({ ...emptyManualItem });
    setPickerOpen(false);
  };

  const batal = async () => {
    if (isDirty) {
      const ok = await confirm({
        title: "Buang penjualan ini?",
        message: "Item dan isian yang sudah dimasukkan belum disimpan.",
        confirmLabel: "Buang",
        destructive: true,
      });
      if (!ok) return;
    }
    navigate("/penjualan");
  };

  const adaError = Boolean(errors.nomor_transaksi || errors.tanggal);
  const detailTerbuka = ubahDetail || adaError;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Penjualan baru</h1>

      <form
        onSubmit={handleSubmit((v) => save.mutate(v))}
        className="flex flex-col gap-6"
      >
        {/* Nomor dan tanggal sudah terisi otomatis, cukup diringkas */}
        <section className="flex flex-col gap-3 rounded-lg border p-3">
          <div className="flex items-center justify-between gap-3 text-sm">
            <p className="min-w-0 truncate text-muted-foreground">
              {nomor} · {tanggal ? formatTanggal(tanggal) : "-"}
            </p>
            {!adaError && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setUbahDetail((v) => !v)}
              >
                {detailTerbuka ? "Tutup" : "Ubah"}
              </Button>
            )}
          </div>

          {detailTerbuka && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="nomor" className="text-sm font-medium">
                  Nomor transaksi
                </label>
                <Input id="nomor" {...register("nomor_transaksi")} />
                {errors.nomor_transaksi && (
                  <p className="text-sm text-destructive">
                    {errors.nomor_transaksi.message}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="tanggal" className="text-sm font-medium">
                  Tanggal
                </label>
                <Input id="tanggal" type="date" {...register("tanggal")} />
                {errors.tanggal && (
                  <p className="text-sm text-destructive">
                    {errors.tanggal.message}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Item</h2>
            {fields.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPickerOpen(true)}
              >
                <Plus /> Tambah produk
              </Button>
            )}
          </div>

          {fields.length === 0 && (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-6 text-center">
              <ShoppingCart className="size-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Belum ada item. Pilih produk yang terjual.
              </p>
              <Button type="button" onClick={() => setPickerOpen(true)}>
                <Plus /> Pilih produk
              </Button>
            </div>
          )}

          {fields.map((field, index) => {
            const item = items[index];
            const itemErrors = errors.items?.[index];
            const manual = !item?.product_id;
            const subtotal =
              (Number(item?.qty) || 0) * (Number(item?.harga_satuan) || 0);

            return (
              <div
                key={field.id}
                className="flex flex-col gap-3 rounded-lg border p-3"
              >
                <input
                  type="hidden"
                  {...register(`items.${index}.product_id`)}
                />

                <div className="flex items-start justify-between gap-2">
                  {manual ? (
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <label
                        htmlFor={`nama-${index}`}
                        className="text-xs text-muted-foreground"
                      >
                        Nama produk
                      </label>
                      <Input
                        id={`nama-${index}`}
                        autoFocus={!item?.nama_produk}
                        placeholder="Ketik nama produk"
                        {...register(`items.${index}.nama_produk`)}
                      />
                      {itemErrors?.nama_produk && (
                        <p className="text-sm text-destructive">
                          {itemErrors.nama_produk.message}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="min-w-0 flex-1 pt-2.5 font-medium">
                      {item?.nama_produk}
                    </p>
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

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-muted-foreground">Jumlah</span>
                    <Controller
                      control={control}
                      name={`items.${index}.qty`}
                      render={({ field: f }) => (
                        <QuantityStepper
                          aria-label={`Jumlah ${item?.nama_produk || "item"}`}
                          value={f.value}
                          onValueChange={f.onChange}
                          onBlur={f.onBlur}
                        />
                      )}
                    />
                    {itemErrors?.qty && (
                      <p className="text-sm text-destructive">
                        {itemErrors.qty.message}
                      </p>
                    )}
                  </div>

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
                </div>

                <div className="flex items-center justify-between border-t pt-2 text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium">{formatRupiah(subtotal)}</span>
                </div>
              </div>
            );
          })}
        </section>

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
            <div className="flex flex-col gap-3 rounded-lg border p-3">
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
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDiterima(total)}
                >
                  Uang pas
                </Button>
              </div>
              {diterima > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {kembalian >= 0 ? "Kembalian" : "Kurang"}
                  </span>
                  <span
                    className={cn(
                      "font-semibold",
                      kembalian < 0 && "text-destructive",
                    )}
                  >
                    {formatRupiah(Math.abs(kembalian))}
                  </span>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pelanggan" className="text-sm font-medium">
              Pelanggan (opsional)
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
            <label htmlFor="catatan" className="text-sm font-medium">
              Catatan (opsional)
            </label>
            <Input id="catatan" {...register("catatan")} />
          </div>
        </section>

        {/* Total dan tombol simpan menempel di atas bilah menu bawah (HP) */}
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex items-center gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur md:bottom-0">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Total</p>
            <p className="truncate text-xl font-bold">{formatRupiah(total)}</p>
          </div>
          <Button type="button" variant="outline" onClick={batal}>
            Batal
          </Button>
          <Button
            type="submit"
            size="lg"
            disabled={save.isPending || fields.length === 0}
          >
            {save.isPending ? "Menyimpan..." : "Simpan"}
          </Button>
        </div>
      </form>

      {/* Di luar <form> supaya tombol Enter di kotak cari tidak ikut menyimpan penjualan */}
      <ProductPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        counts={counts}
        onPick={addProduct}
        onManual={addManual}
      />
    </div>
  );
}
