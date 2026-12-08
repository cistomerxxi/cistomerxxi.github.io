import { Suspense, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import {
  FileSpreadsheet,
  Home,
  LogOut,
  Menu,
  Package,
  Plus,
  Receipt,
  TrendingUp,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/error-boundary";
import { Sheet } from "@/components/sheet";
import { ListSkeleton } from "@/components/states";
import { ThemePicker } from "@/components/theme-picker";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  adminOnly?: boolean;
};

// Menu utama (tampil di bilah bawah HP)
const mainItems: NavItem[] = [
  { to: "/ringkasan", label: "Ringkasan", icon: Home },
  { to: "/penjualan", label: "Penjualan", icon: Receipt },
  { to: "/laporan", label: "Laporan", icon: TrendingUp },
];

// Halaman utama: langsung mencatat penjualan (di HP lewat tombol tengah "Catat")
const catatItem: NavItem = { to: "/", label: "Catat", icon: Plus, end: true };

// Menu lain (masuk ke lembar "Lainnya" di HP)
const moreItems: NavItem[] = [
  { to: "/impor", label: "Impor Produk", icon: FileSpreadsheet },
  { to: "/produk", label: "Produk", icon: Package },
  { to: "/pelanggan", label: "Pelanggan", icon: Users },
  { to: "/pengguna", label: "Pengguna", icon: UserCog, adminOnly: true },
];

function BottomTab({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          "flex h-16 flex-col items-center justify-center gap-1 text-xs",
          isActive ? "font-semibold text-primary" : "text-muted-foreground",
        )
      }
    >
      <Icon className="size-5" />
      {item.label}
    </NavLink>
  );
}

export default function AppLayout() {
  const { profile, isAdmin, signOut } = useAuth();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  const visibleMore = moreItems.filter((i) => !i.adminOnly || isAdmin);
  const desktopItems = [catatItem, ...mainItems, ...visibleMore];
  const moreActive = visibleMore.some((i) => pathname.startsWith(i.to));

  return (
    <div className="min-h-screen pb-24 md:pb-0">
      <header className="sticky top-0 z-30 bg-background/90 backdrop-blur neu-nav-down">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link to="/" className="font-bold">
              elte dua
            </Link>
            <nav className="hidden gap-1 md:flex">
              {desktopItems.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end={l.end}
                  className={({ isActive }) =>
                    cn(
                      "rounded-xl px-3 py-1.5 text-sm transition-all hover:text-primary",
                      isActive && "neu-inset font-semibold text-primary",
                    )
                  }
                >
                  {l.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">
              {profile?.nama ?? "Pengguna"}
              {profile ? ` (${profile.role})` : ""}
            </span>
            <ThemePicker />
            <Button
              variant="outline"
              size="sm"
              className="hidden md:inline-flex"
              onClick={signOut}
            >
              <LogOut /> Keluar
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl p-4">
        {/* Kalau satu halaman error, menu tetap ada dan pesan tampil di sini (bukan layar putih) */}
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<ListSkeleton />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      {/* Bilah menu bawah, hanya di HP */}
      <nav
        aria-label="Menu utama"
        className="fixed inset-x-0 bottom-0 z-30 bg-background neu-nav-up md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center">
          <BottomTab item={mainItems[0]} />
          <BottomTab item={mainItems[1]} />
          {/* Tombol utama: kapsul penuh warna yang sejajar dengan menu lain, tidak menonjol keluar bilah */}
          <div className="flex h-16 items-center justify-center px-1">
            <Link
              to="/"
              aria-label="Catat penjualan baru"
              className="flex h-12 w-full max-w-20 flex-col items-center justify-center gap-0.5 rounded-2xl bg-primary text-primary-foreground neu-raised-sm transition-all active:neu-inset active:scale-95"
            >
              <Plus className="size-5" strokeWidth={2.5} />
              <span className="text-[11px] font-semibold leading-none">Catat</span>
            </Link>
          </div>
          <BottomTab item={mainItems[2]} />
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn(
              "flex h-16 flex-col items-center justify-center gap-1 text-xs",
              moreActive ? "font-semibold text-primary" : "text-muted-foreground",
            )}
          >
            <Menu className="size-5" />
            Lainnya
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Menu lainnya">
        <ul className="flex flex-col">
          {visibleMore.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className="flex h-12 items-center gap-3 rounded-xl px-2 text-base hover:bg-accent"
                >
                  <Icon className="size-5 text-muted-foreground" />
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li className="mt-2 border-t border-border pt-2">
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                signOut();
              }}
              className="flex h-12 w-full items-center gap-3 rounded-md px-2 text-base text-destructive hover:bg-accent"
            >
              <LogOut className="size-5" />
              Keluar
            </button>
          </li>
        </ul>
      </Sheet>
    </div>
  );
}
