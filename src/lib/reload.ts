const KUNCI = "elte-muat-ulang";

/** Hapus service worker dan cache lama, lalu muat ulang supaya mendapat versi terbaru. */
export async function muatUlangBersih() {
  try {
    const regs = await navigator.serviceWorker?.getRegistrations();
    await Promise.all((regs ?? []).map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch {
    // Tidak masalah: tetap lanjut memuat ulang
  }
  window.location.reload();
}

/**
 * Muat ulang otomatis, tapi paling sering sekali per 15 detik supaya tidak berputar terus.
 * Mengembalikan true kalau halaman akan dimuat ulang.
 */
export function muatUlangOtomatis(): boolean {
  try {
    const terakhir = Number(sessionStorage.getItem(KUNCI) ?? 0);
    if (Date.now() - terakhir < 15000) return false;
    sessionStorage.setItem(KUNCI, String(Date.now()));
  } catch {
    return false;
  }
  void muatUlangBersih();
  return true;
}

/** Apakah galat ini karena file halaman versi lama sudah tidak ada setelah pembaruan situs? */
export function galatMuatModul(error: unknown) {
  const pesan = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|importing a module script failed|failed to fetch dynamically|chunkloaderror/i.test(
    pesan,
  );
}
