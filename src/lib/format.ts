const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const angka = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function formatRupiah(value: number | string | null | undefined) {
  return rupiah.format(Number(value ?? 0));
}

/** Angka dengan pemisah ribuan titik tanpa simbol mata uang. Contoh: 1500000 menjadi "1.500.000" */
export function formatAngka(value: number | string | null | undefined) {
  return angka.format(Number(value) || 0);
}

/** Ambil angkanya saja dari teks isian. Contoh: "1.500.000" menjadi 1500000 (rupiah bulat, maksimal 12 digit) */
export function parseAngka(text: string) {
  const digits = text.replace(/\D/g, "").slice(0, 12);
  return digits === "" ? 0 : Number(digits);
}

/** Tanggal lokal dalam format YYYY-MM-DD */
export function toDateString(d: Date = new Date()) {
  return d.toLocaleDateString("sv-SE");
}

export function formatTanggal(value: string) {
  return new Date(value + "T00:00:00").toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** "Hari ini", "Kemarin", atau hari lengkap (contoh: "Senin, 7 Des 2026") */
export function formatHari(value: string) {
  if (value === toDateString()) return "Hari ini";
  const kemarin = new Date();
  kemarin.setDate(kemarin.getDate() - 1);
  if (value === toDateString(kemarin)) return "Kemarin";
  return new Date(value + "T00:00:00").toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Jam dari waktu pencatatan (timestamp), contoh: "14.30" */
export function formatJam(value: string) {
  return new Date(value).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Penjualan tanpa nomor: dikenali lewat nama pelanggan, tanggal, dan jam. */
export function namaPelanggan(nama: string | null | undefined) {
  return nama && nama.trim() ? nama : "Pelanggan umum";
}
