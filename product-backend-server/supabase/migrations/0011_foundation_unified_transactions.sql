-- ============================================================
-- Migration 0011: Foundation - unified transactions + batches + stock logs
-- ------------------------------------------------------------
-- Aligns schema with proposal rules:
-- - One `transactions` table for online + cashier (source column)
-- - Online order/payment/status fields on transactions
-- - Batches (expiry tracking only, no FEFO)
-- - Stock change log
-- - Payment proof storage bucket
-- Idempotent where practical.
-- ============================================================

-- ------------------------------------------------------------
-- 1) Extend transactions for unified online+cashier flow
-- ------------------------------------------------------------
alter table public.transactions
  add column if not exists source text not null default 'kasir',
  add column if not exists status text not null default 'selesai',
  add column if not exists customer_name text,
  add column if not exists customer_phone text,
  add column if not exists address text,
  add column if not exists titik_lokasi text,
  add column if not exists notes text,
  add column if not exists delivery text,
  add column if not exists payment_method text,
  add column if not exists payment_proof_url text,
  add column if not exists payment_confirmed_at timestamptz,
  add column if not exists verified_by uuid references public.profiles (id) on delete set null,
  add column if not exists verified_at timestamptz;

-- Allow online orders without a cashier profile row.
alter table public.transactions
  alter column cashier_id drop not null;

-- Backfill/normalize existing rows
update public.transactions
set source = 'kasir'
where source is null or source = '';

update public.transactions
set status = 'selesai'
where status is null or status = '';

-- Constraints (idempotent via DO blocks)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'transactions_source_check'
  ) then
    alter table public.transactions
      add constraint transactions_source_check
      check (source in ('online', 'kasir'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'transactions_status_check'
  ) then
    alter table public.transactions
      add constraint transactions_status_check
      check (status in ('menunggu_pembayaran', 'menunggu_verifikasi', 'diproses', 'selesai', 'dibatalkan'));
  end if;
end $$;

create index if not exists idx_transactions_source on public.transactions (source);
create index if not exists idx_transactions_status on public.transactions (status);
create index if not exists idx_transactions_payment_confirmed_at on public.transactions (payment_confirmed_at desc);

-- ------------------------------------------------------------
-- 2) Batches (record only; no FEFO / no reorder point logic)
-- ------------------------------------------------------------
create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  expiry_date date not null,
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_batches_product_id on public.batches (product_id);
create index if not exists idx_batches_expiry_date on public.batches (expiry_date);

-- ------------------------------------------------------------
-- 3) Stock logs
-- ------------------------------------------------------------
create table if not exists public.stock_logs (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete restrict,
  batch_id uuid references public.batches (id) on delete set null,
  change_type text not null,
  stock_before integer not null,
  stock_after integer not null,
  delta integer not null,
  reason text,
  source text,
  reference_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_logs_product_id on public.stock_logs (product_id);
create index if not exists idx_stock_logs_created_at on public.stock_logs (created_at desc);
create index if not exists idx_stock_logs_reference_id on public.stock_logs (reference_id);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'stock_logs_change_type_check'
  ) then
    alter table public.stock_logs
      add constraint stock_logs_change_type_check
      check (change_type in ('sale', 'sale_cancel_restore', 'stock_opname', 'batch_in', 'batch_adjustment', 'manual'));
  end if;
end $$;

-- ------------------------------------------------------------
-- 4) RLS for new tables
-- ------------------------------------------------------------
alter table public.batches enable row level security;
alter table public.stock_logs enable row level security;

grant select, insert, update, delete on public.batches, public.stock_logs to authenticated;

drop policy if exists "Staff can read batches" on public.batches;
create policy "Staff can read batches"
  on public.batches for select
  to authenticated
  using (public.is_staff());

drop policy if exists "Admins manage batches" on public.batches;
create policy "Admins manage batches"
  on public.batches for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Staff can read stock logs" on public.stock_logs;
create policy "Staff can read stock logs"
  on public.stock_logs for select
  to authenticated
  using (public.is_staff());

drop policy if exists "Staff can create stock logs" on public.stock_logs;
create policy "Staff can create stock logs"
  on public.stock_logs for insert
  to authenticated
  with check (public.is_staff());

drop policy if exists "Admins manage stock logs" on public.stock_logs;
create policy "Admins manage stock logs"
  on public.stock_logs for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------------------------------------
-- 5) Transactions RLS adjustments for unified model
--    - public (anon/authenticated) can create online orders via RPC only
--      but we also allow reading own order by invoice number through RPC/view pattern;
--      keep direct table access restrictive.
--    - staff can read/manage as before.
-- ------------------------------------------------------------
drop policy if exists "Staff can read transactions" on public.transactions;
create policy "Staff can read transactions"
  on public.transactions for select
  to authenticated
  using (public.is_staff());

-- Allow anon/authenticated to read a transaction by invoice number for order-status page.
-- This is limited by using RPC for status lookup in app; policy kept tight for staff.
-- (No anon select policy on transactions to avoid exposing all orders.)

drop policy if exists "Staff can create transactions" on public.transactions;
create policy "Staff can create transactions"
  on public.transactions for insert
  to authenticated
  with check (public.is_staff() or (source = 'online'));

drop policy if exists "Admins manage transactions" on public.transactions;
create policy "Admins manage transactions"
  on public.transactions for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete transactions" on public.transactions;
create policy "Admins can delete transactions"
  on public.transactions for delete
  to authenticated
  using (public.is_admin());

-- ------------------------------------------------------------
-- 6) Storage bucket for payment proofs
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-proofs',
  'payment-proofs',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read payment proofs" on storage.objects;
create policy "Public can read payment proofs"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'payment-proofs');

drop policy if exists "Anyone can upload payment proofs" on storage.objects;
create policy "Anyone can upload payment proofs"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.extension(name) = any (array['jpg','jpeg','png','webp']))
  );

drop policy if exists "Admins can delete payment proofs" on storage.objects;
create policy "Admins can delete payment proofs"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'payment-proofs' and public.is_admin());
