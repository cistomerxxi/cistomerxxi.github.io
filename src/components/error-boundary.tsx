import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { galatMuatModul, muatUlangBersih, muatUlangOtomatis } from "@/lib/reload";

type Props = { children: ReactNode; resetKey?: string };
type State = { error: Error | null };

/**
 * Mencegah layar putih kosong: kalau satu halaman gagal ditampilkan, pesan dan tombol muat ulang
 * muncul di tempatnya. Pindah ke halaman lain otomatis menutup pesan ini (lewat resetKey).
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
    // Setelah situs diperbarui, file halaman versi lama sudah hilang: muat ulang sekali otomatis
    if (galatMuatModul(error)) muatUlangOtomatis();
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const versiLama = galatMuatModul(error);
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 p-6 text-center">
        <h2 className="text-lg font-semibold">
          {versiLama ? "Situs baru saja diperbarui" : "Halaman gagal ditampilkan"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {versiLama
            ? "Muat ulang untuk memakai versi terbaru."
            : "Coba muat ulang. Kalau masih sama, kabari pengelola dengan pesan di bawah."}
        </p>
        {!versiLama && (
          <p className="max-w-full break-words rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            {error.message}
          </p>
        )}
        <Button onClick={() => muatUlangBersih()}>Muat ulang</Button>
      </div>
    );
  }
}
