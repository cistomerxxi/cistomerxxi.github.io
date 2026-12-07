-- Nomor transaksi dihapus. Sudah diterapkan ke database lewat Supabase dalam dua tahap
-- (hapus_nomor_transaksi_tahap1_cari_produk, lalu hapus_nomor_transaksi_tahap2).
--
-- Tahap 1: kolom dibuat boleh kosong, create_sale versi tanpa nomor ditambahkan, dan kolom bantu
-- pencarian produk (nama + brand) dibuat.
alter table public.sales alter column nomor_transaksi drop not null;

create or replace function public.create_sale(
  p_tanggal date,
  p_pelanggan text,
  p_metode_bayar text,
  p_catatan text,
  p_items jsonb
)
returns uuid
language plpgsql
set search_path to ''
as $function$
declare
  v_sale uuid;
  v_cust uuid;
  v_total numeric(14,2);
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Minimal satu item penjualan diperlukan';
  end if;

  if coalesce(trim(p_pelanggan), '') <> '' then
    select id into v_cust from public.customers
    where lower(nama) = lower(trim(p_pelanggan)) limit 1;
    if v_cust is null then
      insert into public.customers (nama) values (trim(p_pelanggan))
      returning id into v_cust;
    end if;
  end if;

  -- Total dihitung di awal karena staf tidak punya hak UPDATE pada tabel sales
  select coalesce(sum((i->>'qty')::numeric * (i->>'harga_satuan')::numeric), 0)
  into v_total
  from jsonb_array_elements(p_items) i;

  insert into public.sales (tanggal, customer_id, metode_bayar, catatan, total)
  values (
    coalesce(p_tanggal, current_date),
    v_cust,
    nullif(p_metode_bayar, ''),
    nullif(p_catatan, ''),
    v_total
  )
  returning id into v_sale;

  insert into public.sale_items (sale_id, product_id, nama_produk, qty, harga_satuan)
  select
    v_sale,
    nullif(i->>'product_id', '')::uuid,
    i->>'nama_produk',
    (i->>'qty')::numeric,
    (i->>'harga_satuan')::numeric
  from jsonb_array_elements(p_items) i;

  return v_sale;
end;
$function$;

revoke execute on function public.create_sale(date, text, text, text, jsonb) from public, anon;
grant execute on function public.create_sale(date, text, text, text, jsonb) to authenticated;

alter table public.products
  add column if not exists cari text
  generated always as (lower(nama || ' ' || coalesce(brand, ''))) stored;

-- Tahap 2: fungsi lama dan kolom nomor dihapus. import_sales (impor transaksi Excel lama)
-- bergantung pada nomor dan sudah digantikan impor produk.
drop function if exists public.create_sale(text, date, text, text, text, jsonb);
drop function if exists public.import_sales(text, jsonb);
alter table public.sales drop column if exists nomor_transaksi;
