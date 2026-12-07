import { useRef, useState } from "react";
import { Link } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { formatRupiah } from "@/lib/format";
import {
  downloadErrorReport,
  downloadTemplate,
  parseProductsWorkbook,
  type ParseResult,
  type ProductImportRow,
} from "@/lib/excel";

type ImportResult = { baru: number; diperbarui: number; fileName: string };

const PREVIEW_LIMIT = 100;
// File besar dikirim bertahap supaya tidak melewati batas waktu atau ukuran permintaan
const CHUNK_SIZE = 1000;

const statusClass = {
  valid: "text-green-600",
  error: "text-destructive",
  skipped: "text-amber-600",
} as const;

const statusLabel = {
  valid: "OK",
  error: "Error",
  skipped: "Dilewati",
} as const;

export default function ImportPage() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const valid = parsed?.rows.filter((r) => r.status === "valid") ?? [];
  const bad = parsed?.rows.filter((r) => r.status !== "valid") ?? [];

  const run = useMutation<
    ImportResult,
    Error,
    { rows: ProductImportRow[]; fileName: string }
  >({
    mutationFn: async ({ rows, fileName }) => {
      let baru = 0;
      let diperbarui = 0;
      for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
        const bagian = rows.slice(i, i + CHUNK_SIZE).map((r) => ({
          nama: r.nama,
          brand: r.brand,
          harga: r.harga,
        }));
        const { data, error } = await supabase.rpc("import_products", {
          p_rows: bagian,
        });
        if (error) throw error;
        const res = data as { baru: number; diperbarui: number };
        baru += res.baru;
        diperbarui += res.diperbarui;
      }
      return { baru, diperbarui, fileName };
    },
    onSuccess: (res) => {
      setResult(res);
      setParsed(null);
      setFileName("");
      qc.invalidateQueries({ queryKey: ["products"] });
      toast.success(
        `${res.baru} produk baru, ${res.diperbarui} produk diperbarui`,
      );
    },
    onError: (e) =>
      toast.error(
        `Impor gagal: ${friendlyError(e.message)}. Impor ulang aman: produk yang sudah masuk tidak digandakan.`,
      ),
  });

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setResult(null);
    setParsed(null);
    setFileName(f.name);
    setParsing(true);
    try {
      const res = await parseProductsWorkbook(f);
      setParsed(res);
      // Semua baris valid: langsung disimpan tanpa langkah tambahan.
      // Kalau ada baris bermasalah, pratinjau ditampilkan dulu supaya bisa diputuskan.
      const semuaValid =
        !res.headerError &&
        res.rows.length > 0 &&
        res.rows.every((r) => r.status === "valid");
      if (semuaValid) {
        run.mutate({
          rows: res.rows.map((r) => r.data!),
          fileName: f.name,
        });
      }
    } catch {
      toast.error("File tidak bisa dibaca. Pastikan formatnya .xlsx");
      setFileName("");
    } finally {
      setParsing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const reset = () => {
    setParsed(null);
    setFileName("");
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Impor Produk</h1>
        <p className="text-sm text-muted-foreground">
          Hanya admin yang dapat mengimpor produk dari Excel.
        </p>
      </div>
    );
  }

  // Baris bermasalah ditampilkan lebih dulu supaya langsung terlihat
  const tampil = parsed
    ? [...bad, ...valid].slice(0, PREVIEW_LIMIT)
    : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Impor Produk</h1>
        <p className="text-sm text-muted-foreground">
          Unggah daftar produk dari file .xlsx dengan kolom Name, Brand, dan
          Sales Price. Kalau semua baris benar, data langsung disimpan.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => downloadTemplate()}>
          <Download /> Unduh template
        </Button>
        <Button
          onClick={() => inputRef.current?.click()}
          disabled={parsing || run.isPending}
        >
          <FileSpreadsheet />{" "}
          {parsing
            ? "Membaca file..."
            : run.isPending
              ? "Menyimpan..."
              : "Pilih file Excel"}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx"
          className="hidden"
          onChange={onFile}
        />
      </div>

      {parsed?.headerError && (
        <p className="rounded-lg border border-destructive p-3 text-sm text-destructive">
          {parsed.headerError}
        </p>
      )}

      {parsed && !parsed.headerError && (
        <section className="flex flex-col gap-4 rounded-lg border p-4">
          <h2 className="font-semibold">Pratinjau: {fileName}</h2>

          {parsed.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Tidak ada baris data di file ini.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-md bg-muted p-3">
                  <p className="text-xs text-muted-foreground">Total baris</p>
                  <p className="text-lg font-bold">{parsed.rows.length}</p>
                </div>
                <div className="rounded-md bg-muted p-3">
                  <p className="text-xs text-muted-foreground">Baris valid</p>
                  <p className="text-lg font-bold text-green-600">
                    {valid.length}
                  </p>
                </div>
                <div className="rounded-md bg-muted p-3">
                  <p className="text-xs text-muted-foreground">
                    Bermasalah / dilewati
                  </p>
                  <p className="text-lg font-bold text-destructive">
                    {bad.length}
                  </p>
                </div>
              </div>

              <div className="max-h-96 overflow-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted text-left">
                    <tr>
                      <th className="px-3 py-2">Baris</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Brand</th>
                      <th className="px-3 py-2 text-right">Sales Price</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tampil.map((r) => (
                      <tr key={r.baris} className="border-t align-top">
                        <td className="px-3 py-2">{r.baris}</td>
                        <td className="px-3 py-2">{r.nama || "-"}</td>
                        <td className="px-3 py-2">{r.brand || "-"}</td>
                        <td className="px-3 py-2 text-right">
                          {r.data ? formatRupiah(r.data.harga) : r.harga || "-"}
                        </td>
                        <td className={`px-3 py-2 ${statusClass[r.status]}`}>
                          <span className="font-medium">
                            {statusLabel[r.status]}
                          </span>
                          {r.errors.length > 0 && (
                            <span className="block text-xs">
                              {r.errors.join("; ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsed.rows.length > PREVIEW_LIMIT && (
                <p className="text-xs text-muted-foreground">
                  Menampilkan {PREVIEW_LIMIT} baris dari {parsed.rows.length}
                  (yang bermasalah didahulukan). Semua baris valid tetap ikut
                  diimpor.
                </p>
              )}
            </>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() =>
                run.mutate({
                  rows: valid.map((r) => r.data!),
                  fileName,
                })
              }
              disabled={valid.length === 0 || run.isPending}
            >
              {run.isPending ? "Menyimpan..." : `Impor ${valid.length} produk`}
            </Button>
            {bad.length > 0 && (
              <Button
                variant="outline"
                onClick={() =>
                  downloadErrorReport(
                    bad.map((r) => ({
                      baris: r.baris,
                      nama: r.nama,
                      pesan: r.errors.join("; "),
                    })),
                  )
                }
              >
                <Download /> Unduh daftar masalah
              </Button>
            )}
            <Button variant="ghost" onClick={reset} disabled={run.isPending}>
              Batal
            </Button>
          </div>
          {bad.length > 0 && valid.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Hanya baris yang valid yang akan diimpor. Baris bermasalah
              dilewati.
            </p>
          )}
        </section>
      )}

      {result && (
        <section className="flex flex-col gap-3 rounded-lg border p-4">
          <h2 className="font-semibold">Impor selesai</h2>
          <p className="text-sm">
            <span className="font-medium text-green-600">
              {result.baru} produk baru
            </span>
            , {result.diperbarui} produk diperbarui harganya dari{" "}
            {result.fileName}.
          </p>
          <div>
            <Button asChild variant="outline">
              <Link to="/produk">Lihat daftar produk</Link>
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
