import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  CircleAlert,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShoppingBag,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

// Supabase mewajibkan email. Untuk login dengan username, username diubah menjadi
// email internal "username@elte2.local" (tidak ada email yang dikirim ke alamat ini).
const EMAIL_DOMAIN = "elte2.local";
const USERNAME_KEY = "elte2:username";

const schema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "Username wajib diisi")
    .refine(
      (v) => v.includes("@") || /^[a-zA-Z0-9._-]+$/.test(v),
      "Username hanya boleh huruf, angka, titik, garis bawah, dan strip",
    ),
  // Saat masuk, panjang sandi tidak diperiksa: cukup tidak kosong.
  password: z.string().min(1, "Kata sandi wajib diisi"),
});
type FormValues = z.infer<typeof schema>;

function toEmail(username: string) {
  const u = username.trim();
  return u.includes("@") ? u : `${u.toLowerCase()}@${EMAIL_DOMAIN}`;
}

// Penyimpanan browser bisa tidak tersedia (mode pribadi), jadi selalu dibungkus try/catch.
function bacaUsername() {
  try {
    return localStorage.getItem(USERNAME_KEY) ?? "";
  } catch {
    return "";
  }
}
function simpanUsername(v: string) {
  try {
    localStorage.setItem(USERNAME_KEY, v);
  } catch {
    /* abaikan */
  }
}

export default function LoginPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [gagal, setGagal] = useState("");
  const [lihat, setLihat] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [ingat] = useState(bacaUsername);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { username: ingat, password: "" },
  });

  if (!loading && session) return <Navigate to="/" replace />;

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    setGagal("");
    const { error } = await supabase.auth.signInWithPassword({
      email: toEmail(values.username),
      password: values.password,
    });
    setSubmitting(false);
    if (error) {
      const jaringan = /fetch|network|failed/i.test(error.message);
      setGagal(
        jaringan
          ? "Tidak bisa terhubung. Periksa koneksi internet lalu coba lagi."
          : "Username atau kata sandi salah. Periksa lagi, lalu coba masuk kembali.",
      );
      return;
    }
    simpanUsername(values.username.trim());
    navigate("/", { replace: true });
  };

  const cekCaps = (e: React.KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(e.getModifierState("CapsLock"));

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-8 p-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex size-16 items-center justify-center rounded-3xl bg-background text-primary neu-raised">
          <ShoppingBag className="size-8" aria-hidden />
        </div>
        <div>
          <h1 className="text-3xl font-bold">elte dua</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Masuk untuk mencatat penjualan
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-5"
      >
        {gagal && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{gagal}</span>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="username" className="text-sm font-medium">
            Username
          </label>
          <div className="relative">
            <User
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="username"
              className="pl-10"
              placeholder="Contoh: budi"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              autoFocus={!ingat}
              aria-invalid={Boolean(errors.username)}
              {...register("username", { onChange: () => setGagal("") })}
            />
          </div>
          {errors.username && (
            <p className="text-sm text-destructive">
              {errors.username.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-sm font-medium">
            Kata sandi
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="password"
              type={lihat ? "text" : "password"}
              className="px-10"
              placeholder="Kata sandi"
              autoComplete="current-password"
              autoFocus={Boolean(ingat)}
              enterKeyHint="go"
              aria-invalid={Boolean(errors.password)}
              onKeyUp={cekCaps}
              onKeyDown={cekCaps}
              {...register("password", { onChange: () => setGagal("") })}
            />
            <button
              type="button"
              onClick={() => setLihat((v) => !v)}
              aria-label={lihat ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              aria-pressed={lihat}
              className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
            >
              {lihat ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
            </button>
          </div>
          {capsLock && (
            <p className="text-sm text-muted-foreground">
              Caps Lock sedang aktif.
            </p>
          )}
          {errors.password && (
            <p className="text-sm text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="animate-spin" /> Memproses...
            </>
          ) : (
            "Masuk"
          )}
        </Button>

        <p className="text-center text-sm text-muted-foreground">
          Lupa kata sandi atau belum punya akun? Hubungi admin.
        </p>
      </form>
    </main>
  );
}
