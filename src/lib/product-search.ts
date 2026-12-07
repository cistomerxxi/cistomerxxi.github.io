import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export type ProductHit = {
  id: string;
  nama: string;
  brand: string | null;
  sku: string | null;
  harga: number;
  aktif: boolean;
};

export const SEARCH_LIMIT = 20;

/** Menunda nilai sampai pengguna berhenti mengetik sebentar. */
export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * Saran produk saat mengetik. Pencarian dilakukan di database (bukan memuat semua produk):
 * kata awal didahulukan, tanda baca dan spasi diabaikan ("02 60" cocok dengan "02-60"),
 * dan brand ikut dicocokkan.
 */
export function useProductSearch(query: string, onlyActive = true) {
  const q = useDebounced(query.trim(), 250);
  const result = useQuery({
    queryKey: ["products", "search", q, onlyActive],
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_products", {
        p_query: q,
        p_limit: SEARCH_LIMIT,
        p_only_active: onlyActive,
      });
      if (error) throw error;
      return (data ?? []) as ProductHit[];
    },
  });
  // Saat kotak cari kosong, tidak ada hasil yang ditampilkan
  const aktif = query.trim().length > 0;
  return {
    hits: aktif ? result.data : undefined,
    // true selama menunggu jeda ketik atau permintaan berjalan
    loading: aktif && (q !== query.trim() || result.isFetching),
    error: aktif ? result.error : null,
    refetch: result.refetch,
  };
}
