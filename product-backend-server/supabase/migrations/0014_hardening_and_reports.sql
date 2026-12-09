-- ============================================================
-- Migration 0014: RLS hardening + sales report RPC
-- ============================================================

-- Tighten transactions insert: only staff can insert directly.
-- Online/POS creation happens via SECURITY DEFINER RPCs.
drop policy if exists "Staff can create transactions" on public.transactions;
create policy "Staff can create transactions"
  on public.transactions for insert
  to authenticated
  with check (public.is_staff());

-- Ensure anon cannot read transactions directly (public uses get_order_public RPC).
drop policy if exists "Anon can read own order" on public.transactions;

-- Legacy web_orders/web_order_items: lock down public access (unified model uses transactions).
drop policy if exists "Anyone can create web orders" on public.web_orders;
drop policy if exists "Staff can read web orders" on public.web_orders;
drop policy if exists "Anyone can create web order items" on public.web_order_items;
drop policy if exists "Staff can read web order items" on public.web_order_items;

create policy "Staff can read web orders legacy"
  on public.web_orders for select
  to authenticated
  using (public.is_staff());
create policy "Staff can read web order items legacy"
  on public.web_order_items for select
  to authenticated
  using (public.is_staff());

-- Revoke anon write on legacy tables
revoke insert, update, delete on public.web_orders, public.web_order_items from anon;
revoke insert, update, delete on public.web_orders, public.web_order_items from authenticated;
grant select on public.web_orders, public.web_order_items to authenticated;

-- Storage: keep payment proof upload public (needed before auth), but narrow update.
drop policy if exists "Anyone can upload payment proofs" on storage.objects;
create policy "Anyone can upload payment proofs"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.extension(name) = any (array['jpg','jpeg','png','webp']))
  );

-- Sales report top products
create or replace function public.get_sales_top_products(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_source text default null
)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(json_agg(row_to_json(x)), '[]'::json)
  from (
    select
      p.id as product_id,
      p.name,
      sum(ti.quantity)::integer as qty,
      sum(ti.subtotal)::integer as omzet
    from public.transaction_items ti
    join public.transactions t on t.id = ti.transaction_id
    join public.products p on p.id = ti.product_id
    where (p_source is null or t.source = p_source)
      and (p_from is null or t.created_at >= p_from)
      and (p_to is null or t.created_at <= p_to)
      and (t.source = 'kasir' or (t.source = 'online' and t.status in ('diproses','selesai')))
    group by p.id, p.name
    order by qty desc, omzet desc
    limit 10
  ) x;
$$;

grant execute on function public.get_sales_top_products(timestamptz, timestamptz, text) to authenticated;

-- Ensure realtime for notifications works
do $$ begin alter publication supabase_realtime add table public.batches; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.products; exception when others then null; end $$;
