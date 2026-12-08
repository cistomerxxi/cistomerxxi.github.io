import { useCallback, useEffect, useState } from "react";

export type Tema = "neumorphism" | "clay";
export type Mode = "terang" | "gelap" | "otomatis";

export const DAFTAR_TEMA: {
  key: Tema;
  label: string;
  ket: string;
  warna: [string, string];
}[] = [
  {
    key: "neumorphism",
    label: "Neumorphism",
    ket: "Lembut, timbul",
    warna: ["#e9ebf3", "#5b5fd6"],
  },
  {
    key: "clay",
    label: "Claymorphism",
    ket: "Pastel, kenyal",
    warna: ["#f1e8ff", "#8a3ff0"],
  },
];

export const DAFTAR_MODE: { key: Mode; label: string }[] = [
  { key: "terang", label: "Terang" },
  { key: "gelap", label: "Gelap" },
  { key: "otomatis", label: "Otomatis" },
];

const KUNCI_TEMA = "elte2:tema";
const KUNCI_MODE = "elte2:mode";

// Warna bilah browser di HP, mengikuti tema dan mode
const WARNA_BILAH: Record<Tema, { terang: string; gelap: string }> = {
  neumorphism: { terang: "#e9ebf3", gelap: "#1c1f2b" },
  clay: { terang: "#efe7fb", gelap: "#2a2144" },
};

// Penyimpanan browser bisa tidak tersedia (mode pribadi), jadi selalu dibungkus try/catch.
function baca<T extends string>(kunci: string, sah: readonly T[], awal: T): T {
  try {
    const v = localStorage.getItem(kunci);
    return sah.includes(v as T) ? (v as T) : awal;
  } catch {
    return awal;
  }
}

function simpan(kunci: string, nilai: string) {
  try {
    localStorage.setItem(kunci, nilai);
  } catch {
    /* abaikan */
  }
}

function apakahGelap(mode: Mode) {
  return (
    mode === "gelap" ||
    (mode === "otomatis" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)
  );
}

export function terapkanTampilan(tema: Tema, mode: Mode) {
  const root = document.documentElement;
  const gelap = apakahGelap(mode);
  root.dataset.tema = tema;
  root.classList.toggle("dark", gelap);
  root.style.colorScheme = gelap ? "dark" : "light";
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", WARNA_BILAH[tema][gelap ? "gelap" : "terang"]);
}

export function useTampilan() {
  const [tema, setTemaState] = useState<Tema>(() =>
    baca<Tema>(KUNCI_TEMA, ["neumorphism", "clay"], "neumorphism"),
  );
  const [mode, setModeState] = useState<Mode>(() =>
    baca<Mode>(KUNCI_MODE, ["terang", "gelap", "otomatis"], "terang"),
  );

  useEffect(() => {
    terapkanTampilan(tema, mode);
    if (mode !== "otomatis") return;
    // Mode otomatis: ikuti perubahan pengaturan gelap/terang perangkat
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const ubah = () => terapkanTampilan(tema, mode);
    mq.addEventListener("change", ubah);
    return () => mq.removeEventListener("change", ubah);
  }, [tema, mode]);

  const setTema = useCallback((t: Tema) => {
    simpan(KUNCI_TEMA, t);
    setTemaState(t);
  }, []);
  const setMode = useCallback((m: Mode) => {
    simpan(KUNCI_MODE, m);
    setModeState(m);
  }, []);

  return { tema, mode, setTema, setMode };
}
