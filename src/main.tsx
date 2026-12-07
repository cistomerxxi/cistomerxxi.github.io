import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { muatUlangOtomatis } from "@/lib/reload";
import "./index.css";

// Setelah situs diperbarui, file halaman versi lama sudah tidak ada. Vite memberi tahu lewat
// kejadian ini: muat ulang sekali supaya versi terbaru terpakai, bukan layar putih.
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  muatUlangOtomatis();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
