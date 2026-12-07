import { lazy, type ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router";
import { Toaster } from "sonner";
import { AuthProvider } from "@/lib/auth";
import AppLayout from "@/components/AppLayout";
import { DialogProvider } from "@/components/dialogs";
import { ErrorBoundary } from "@/components/error-boundary";
import ProtectedRoute from "@/components/ProtectedRoute";
import LoginPage from "@/pages/LoginPage";
import { galatMuatModul, muatUlangOtomatis } from "@/lib/reload";

// Halaman dimuat saat dibuka, supaya layar pertama lebih cepat tampil di HP.
// Kalau file halaman versi lama sudah hilang karena situs diperbarui, muat ulang sekali otomatis.
function lazyHalaman(load: () => Promise<{ default: ComponentType }>) {
  return lazy(async () => {
    try {
      return await load();
    } catch (e) {
      if (galatMuatModul(e) && muatUlangOtomatis()) {
        // Halaman sedang dimuat ulang: tahan di layar pemuatan
        return new Promise<never>(() => {});
      }
      throw e;
    }
  });
}

const HomePage = lazyHalaman(() => import("@/pages/HomePage"));
const SalesPage = lazyHalaman(() => import("@/pages/SalesPage"));
const NewSalePage = lazyHalaman(() => import("@/pages/NewSalePage"));
const SaleDetailPage = lazyHalaman(() => import("@/pages/SaleDetailPage"));
const ImportPage = lazyHalaman(() => import("@/pages/ImportPage"));
const ReportsPage = lazyHalaman(() => import("@/pages/ReportsPage"));
const ProductsPage = lazyHalaman(() => import("@/pages/ProductsPage"));
const CustomersPage = lazyHalaman(() => import("@/pages/CustomersPage"));
const UsersPage = lazyHalaman(() => import("@/pages/UsersPage"));

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <DialogProvider>
          <ErrorBoundary>
            <BrowserRouter basename={import.meta.env.BASE_URL}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route element={<ProtectedRoute />}>
                  <Route element={<AppLayout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/penjualan" element={<SalesPage />} />
                    <Route path="/penjualan/baru" element={<NewSalePage />} />
                    <Route path="/penjualan/:id" element={<SaleDetailPage />} />
                    <Route path="/impor" element={<ImportPage />} />
                    <Route path="/laporan" element={<ReportsPage />} />
                    <Route path="/produk" element={<ProductsPage />} />
                    <Route path="/pelanggan" element={<CustomersPage />} />
                    <Route path="/pengguna" element={<UsersPage />} />
                  </Route>
                </Route>
              </Routes>
            </BrowserRouter>
          </ErrorBoundary>
        </DialogProvider>
      </AuthProvider>
      <Toaster richColors position="top-center" />
    </QueryClientProvider>
  );
}
