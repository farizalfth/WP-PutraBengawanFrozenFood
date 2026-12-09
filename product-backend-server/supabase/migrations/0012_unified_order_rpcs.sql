-- ============================================================
-- Migration 0012: Unified order/payment/stock RPCs
-- ------------------------------------------------------------
-- - create_pos_transaction: cashier/admin POS sale (atomic + stock log)
-- - create_online_order: public checkout creates transaction(source=online)
-- - get_order_public: public order status lookup by invoice number
-- - confirm_online_payment: attach proof URL + move to menunggu_verifikasi
-- - verify_online_payment: admin verifies/rejects/updates status
-- - adjust_stock_opname: admin stock opname + stock log
-- Replaces old create_transaction behavior while keeping legacy signature
-- as a compatibility wrapper.
-- ============================================================

-- Helper: current profile id
create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p where p.user_id = auth.uid() limit 1;
$$;

grant execute on function public.current_profile_id() to anon, authenticated;

-- ------------------------------------------------------------
-- POS transaction (atomic stock decrement + logs)
-- ------------------------------------------------------------
create or replace function public.create_pos_transaction(
  p_invoice_number text,
  p_total_amount integer,
  p_payment_amount integer,
  p_change_amount integer,
  p_items jsonb
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_transaction_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_quantity integer;
  v_price integer;
  v_current_stock integer;
  v_name text;
  v_cashier_id uuid;
begin
  if not public.is_staff() then
    raise exception 'Anda tidak memiliki izin';
  end if;

  v_cashier_id := public.current_profile_id();
  if v_cashier_id is null then
    raise exception 'Profil kasir tidak ditemukan';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Item transaksi kosong';
  end if;

  insert into public.transactions (
    invoice_number, cashier_id, total_amount, payment_amount, change_amount,
    source, status, payment_method
  ) values (
    p_invoice_number, v_cashier_id, p_total_amount, p_payment_amount, p_change_amount,
    'kasir', 'selesai', 'cash'
  ) returning id into v_transaction_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_quantity := coalesce((v_item ->> 'quantity')::integer, 0);
    v_price := coalesce((v_item ->> 'price')::integer, 0);

    if v_product_id is null or v_quantity <= 0 then
      raise exception 'Item transaksi tidak valid';
    end if;

    select stock, name into v_current_stock, v_name
    from public.products
    where id = v_product_id
    for update;

    if v_current_stock is null then
      raise exception 'Produk tidak ditemukan';
    end if;

    if v_current_stock < v_quantity then
      raise exception 'Stok "%" tidak mencukupi (tersisa %, diminta %)', coalesce(v_name, 'produk'), v_current_stock, v_quantity;
    end if;

    insert into public.transaction_items (transaction_id, product_id, quantity, price, subtotal)
    values (v_transaction_id, v_product_id, v_quantity, v_price, v_price * v_quantity);

    update public.products
      set stock = stock - v_quantity,
          updated_at = now()
    where id = v_product_id;

    insert into public.stock_logs (
      product_id, change_type, stock_before, stock_after, delta, reason, source, reference_id, created_by
    ) values (
      v_product_id, 'sale', v_current_stock, v_current_stock - v_quantity, -v_quantity,
      'Penjualan kasir ' || p_invoice_number, 'kasir', v_transaction_id, v_cashier_id
    );
  end loop;

  return (
    select jsonb_build_object(
      'id', t.id,
      'invoice_number', t.invoice_number,
      'total_amount', t.total_amount,
      'payment_amount', t.payment_amount,
      'change_amount', t.change_amount,
      'status', t.status,
      'source', t.source,
      'created_at', t.created_at
    )
    from public.transactions t
    where t.id = v_transaction_id
  );
end;
$$;

grant execute on function public.create_pos_transaction(text, integer, integer, integer, jsonb) to authenticated;

-- Legacy wrapper for existing frontend call shape.
create or replace function public.create_transaction(
  invoice_number text,
  cashier_id uuid,
  total_amount integer,
  payment_amount integer,
  change_amount integer,
  items jsonb
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.create_pos_transaction(invoice_number, total_amount, payment_amount, change_amount, items);
end;
$$;

grant execute on function public.create_transaction(text, uuid, integer, integer, integer, jsonb) to authenticated;

-- ------------------------------------------------------------
-- Online order creation (NO stock deduction yet)
-- Stock is deducted only after admin verification/processing decision.
-- ------------------------------------------------------------
create or replace function public.create_online_order(
  p_order_number text,
  p_customer_name text,
  p_customer_phone text,
  p_address text,
  p_titik_lokasi text,
  p_notes text,
  p_delivery text,
  p_payment_method text,
  p_total_amount integer,
  p_items jsonb
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_transaction_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_quantity integer;
  v_price integer;
  v_current_stock integer;
  v_name text;
  v_subtotal integer;
begin
  if p_customer_name is null or btrim(p_customer_name) = '' then
    raise exception 'Nama pelanggan wajib diisi';
  end if;
  if p_customer_phone is null or btrim(p_customer_phone) = '' then
    raise exception 'Nomor WhatsApp wajib diisi';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang kosong';
  end if;

  insert into public.transactions (
    invoice_number, cashier_id, total_amount, payment_amount, change_amount,
    source, status, customer_name, customer_phone, address, titik_lokasi, notes,
    delivery, payment_method
  ) values (
    p_order_number, null, p_total_amount, 0, 0,
    'online', 'menunggu_pembayaran', btrim(p_customer_name), btrim(p_customer_phone),
    nullif(btrim(coalesce(p_address, '')), ''),
    nullif(btrim(coalesce(p_titik_lokasi, '')), ''),
    nullif(btrim(coalesce(p_notes, '')), ''),
    coalesce(nullif(p_delivery, ''), 'pickup'),
    coalesce(nullif(p_payment_method, ''), 'transfer')
  ) returning id into v_transaction_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_quantity := coalesce((v_item ->> 'quantity')::integer, 0);
    v_price := coalesce((v_item ->> 'price')::integer, 0);
    v_subtotal := coalesce((v_item ->> 'subtotal')::integer, v_price * v_quantity);

    if v_product_id is null or v_quantity <= 0 then
      raise exception 'Item pesanan tidak valid';
    end if;

    select stock, name into v_current_stock, v_name
    from public.products
    where id = v_product_id;

    if v_current_stock is null then
      raise exception 'Produk tidak ditemukan';
    end if;
    if v_current_stock < v_quantity then
      raise exception 'Stok "%" tidak mencukupi (tersisa %, diminta %)', coalesce(v_name, 'produk'), v_current_stock, v_quantity;
    end if;

    insert into public.transaction_items (transaction_id, product_id, quantity, price, subtotal)
    values (v_transaction_id, v_product_id, v_quantity, v_price, v_subtotal);
  end loop;

  return json_build_object(
    'id', v_transaction_id,
    'order_number', p_order_number,
    'status', 'menunggu_pembayaran'
  );
end;
$$;

grant execute on function public.create_online_order(text, text, text, text, text, text, text, text, integer, jsonb) to anon, authenticated;

-- ------------------------------------------------------------
-- Public order lookup by invoice/order number (safe projection)
-- ------------------------------------------------------------
create or replace function public.get_order_public(p_order_number text)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'id', t.id,
    'order_number', t.invoice_number,
    'created_at', t.created_at,
    'status', t.status,
    'source', t.source,
    'customer_name', t.customer_name,
    'customer_phone', t.customer_phone,
    'address', t.address,
    'titik_lokasi', t.titik_lokasi,
    'notes', t.notes,
    'delivery', t.delivery,
    'payment_method', t.payment_method,
    'payment_proof_url', t.payment_proof_url,
    'payment_confirmed_at', t.payment_confirmed_at,
    'total_amount', t.total_amount,
    'items', coalesce((
      select json_agg(json_build_object(
        'product_id', ti.product_id,
        'name', coalesce(p.name, 'Produk'),
        'quantity', ti.quantity,
        'price', ti.price,
        'subtotal', ti.subtotal
      ))
      from public.transaction_items ti
      left join public.products p on p.id = ti.product_id
      where ti.transaction_id = t.id
    ), '[]'::json)
  )
  from public.transactions t
  where t.invoice_number = p_order_number
    and t.source = 'online'
  limit 1;
$$;

grant execute on function public.get_order_public(text) to anon, authenticated;

-- ------------------------------------------------------------
-- Confirm online payment (upload proof URL first from client)
-- ------------------------------------------------------------
create or replace function public.confirm_online_payment(
  p_order_number text,
  p_payment_proof_url text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
begin
  select id, status, source into v_order
  from public.transactions
  where invoice_number = p_order_number and source = 'online'
  limit 1;

  if v_order.id is null then
    raise exception 'Pesanan tidak ditemukan';
  end if;

  if p_payment_proof_url is null or btrim(p_payment_proof_url) = '' then
    raise exception 'Bukti pembayaran wajib diunggah';
  end if;

  if v_order.status in ('dibatalkan', 'selesai') then
    raise exception 'Pesanan tidak dapat dikonfirmasi pada status ini';
  end if;

  update public.transactions
  set payment_proof_url = p_payment_proof_url,
      payment_confirmed_at = now(),
      status = case
        when status = 'menunggu_pembayaran' then 'menunggu_verifikasi'
        else status
      end
  where id = v_order.id;

  return (select public.get_order_public(p_order_number));
end;
$$;

grant execute on function public.confirm_online_payment(text, text) to anon, authenticated;

-- ------------------------------------------------------------
-- Admin verifies online payment / updates status
-- - when moving to diproses/selesai from non-stock-deducted state, deduct stock atomically
-- - when cancelling after deduction, restore stock
-- Uses a marker in stock_logs(reference_id + change_type sale) to know deduction.
-- ------------------------------------------------------------
create or replace function public.admin_update_online_order_status(
  p_order_id uuid,
  p_new_status text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_item record;
  v_stock integer;
  v_name text;
  v_profile_id uuid;
  v_already_deducted boolean;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang dapat memverifikasi pesanan';
  end if;

  if p_new_status not in ('menunggu_pembayaran','menunggu_verifikasi','diproses','selesai','dibatalkan') then
    raise exception 'Status tidak valid';
  end if;

  select * into v_order
  from public.transactions
  where id = p_order_id and source = 'online'
  for update;

  if v_order.id is null then
    raise exception 'Pesanan online tidak ditemukan';
  end if;

  v_profile_id := public.current_profile_id();

  select exists (
    select 1 from public.stock_logs
    where reference_id = v_order.id and change_type = 'sale' and source = 'online'
  ) into v_already_deducted;

  -- Deduct stock when approving/processing and not yet deducted
  if p_new_status in ('diproses', 'selesai') and not v_already_deducted then
    if v_order.payment_proof_url is null then
      raise exception 'Bukti pembayaran belum diunggah';
    end if;

    for v_item in
      select ti.product_id, ti.quantity, p.name
      from public.transaction_items ti
      join public.products p on p.id = ti.product_id
      where ti.transaction_id = v_order.id
    loop
      select stock into v_stock from public.products where id = v_item.product_id for update;
      v_name := v_item.name;
      if v_stock is null then
        raise exception 'Produk tidak ditemukan';
      end if;
      if v_stock < v_item.quantity then
        raise exception 'Stok "%" tidak mencukupi (tersisa %, diminta %)', coalesce(v_name, 'produk'), v_stock, v_item.quantity;
      end if;

      update public.products
      set stock = stock - v_item.quantity, updated_at = now()
      where id = v_item.product_id;

      insert into public.stock_logs (
        product_id, change_type, stock_before, stock_after, delta, reason, source, reference_id, created_by
      ) values (
        v_item.product_id, 'sale', v_stock, v_stock - v_item.quantity, -v_item.quantity,
        'Pesanan online ' || v_order.invoice_number, 'online', v_order.id, v_profile_id
      );
    end loop;
  end if;

  -- Restore stock if cancelled after deduction
  if p_new_status = 'dibatalkan' and v_already_deducted then
    for v_item in
      select ti.product_id, ti.quantity, p.name
      from public.transaction_items ti
      join public.products p on p.id = ti.product_id
      where ti.transaction_id = v_order.id
    loop
      select stock into v_stock from public.products where id = v_item.product_id for update;
      update public.products
      set stock = stock + v_item.quantity, updated_at = now()
      where id = v_item.product_id;

      insert into public.stock_logs (
        product_id, change_type, stock_before, stock_after, delta, reason, source, reference_id, created_by
      ) values (
        v_item.product_id, 'sale_cancel_restore', v_stock, v_stock + v_item.quantity, v_item.quantity,
        'Pembatalan pesanan online ' || v_order.invoice_number, 'online', v_order.id, v_profile_id
      );
    end loop;
  end if;

  update public.transactions
  set status = p_new_status,
      verified_by = case when p_new_status in ('diproses','selesai','dibatalkan','menunggu_pembayaran','menunggu_verifikasi') then v_profile_id else verified_by end,
      verified_at = case when p_new_status in ('diproses','selesai','dibatalkan') then now() else verified_at end
  where id = v_order.id;

  return (
    select json_build_object(
      'id', t.id,
      'invoice_number', t.invoice_number,
      'status', t.status,
      'source', t.source,
      'payment_proof_url', t.payment_proof_url
    ) from public.transactions t where t.id = v_order.id
  );
end;
$$;

grant execute on function public.admin_update_online_order_status(uuid, text) to authenticated;

-- ------------------------------------------------------------
-- Stock opname (admin)
-- ------------------------------------------------------------
create or replace function public.adjust_stock_opname(
  p_product_id uuid,
  p_actual_stock integer,
  p_reason text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock integer;
  v_name text;
  v_profile_id uuid;
  v_delta integer;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang dapat melakukan stok opname';
  end if;
  if p_actual_stock < 0 then
    raise exception 'Stok fisik tidak boleh negatif';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Alasan penyesuaian wajib diisi';
  end if;

  v_profile_id := public.current_profile_id();

  select stock, name into v_stock, v_name
  from public.products
  where id = p_product_id
  for update;

  if v_stock is null then
    raise exception 'Produk tidak ditemukan';
  end if;

  v_delta := p_actual_stock - v_stock;

  update public.products
  set stock = p_actual_stock,
      updated_at = now()
  where id = p_product_id;

  insert into public.stock_logs (
    product_id, change_type, stock_before, stock_after, delta, reason, source, reference_id, created_by
  ) values (
    p_product_id, 'stock_opname', v_stock, p_actual_stock, v_delta,
    btrim(p_reason), 'admin', null, v_profile_id
  );

  return json_build_object(
    'product_id', p_product_id,
    'product_name', v_name,
    'stock_before', v_stock,
    'stock_after', p_actual_stock,
    'delta', v_delta
  );
end;
$$;

grant execute on function public.adjust_stock_opname(uuid, integer, text) to authenticated;

-- ------------------------------------------------------------
-- Delete transaction (admin) - restores stock for deducted sales
-- ------------------------------------------------------------
create or replace function public.delete_transaction(p_transaction_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx record;
  v_item record;
  v_stock integer;
  v_profile_id uuid;
  v_deducted boolean;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang dapat menghapus transaksi';
  end if;

  select * into v_tx from public.transactions where id = p_transaction_id for update;
  if v_tx.id is null then
    raise exception 'Transaksi tidak ditemukan';
  end if;

  v_profile_id := public.current_profile_id();
  select exists(
    select 1 from public.stock_logs where reference_id = v_tx.id and change_type='sale'
  ) into v_deducted;

  if v_deducted then
    for v_item in
      select ti.product_id, ti.quantity from public.transaction_items ti where ti.transaction_id = v_tx.id
    loop
      select stock into v_stock from public.products where id = v_item.product_id for update;
      if v_stock is not null then
        update public.products set stock = stock + v_item.quantity, updated_at = now() where id = v_item.product_id;
        insert into public.stock_logs(product_id, change_type, stock_before, stock_after, delta, reason, source, reference_id, created_by)
        values (v_item.product_id, 'sale_cancel_restore', v_stock, v_stock + v_item.quantity, v_item.quantity,
          'Hapus transaksi ' || v_tx.invoice_number, v_tx.source, v_tx.id, v_profile_id);
      end if;
    end loop;
  end if;

  delete from public.transactions where id = p_transaction_id;
end;
$$;

grant execute on function public.delete_transaction(uuid) to authenticated;

-- ------------------------------------------------------------
-- Dashboard stats (updated for unified model)
-- ------------------------------------------------------------
create or replace function public.get_dashboard_stats()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result json;
begin
  if not public.is_staff() then
    raise exception 'Anda tidak memiliki izin';
  end if;

  select json_build_object(
    'totalProducts', (select count(*) from public.products),
    'totalCategories', (select count(*) from public.categories),
    'totalTransactions', (select count(*) from public.transactions where source='kasir' or (source='online' and status in ('diproses','selesai'))),
    'todayRevenue', coalesce((
      select sum(total_amount) from public.transactions
      where created_at >= date_trunc('day', now())
        and (source='kasir' or (source='online' and status in ('diproses','selesai')))
    ), 0),
    'lowStockProducts', coalesce((
      select json_agg(json_build_object('id', id, 'name', name, 'stock', stock, 'image_url', image_url))
      from public.products where stock <= 10 order by stock asc, name asc limit 20
    ), '[]'::json),
    'recentTransactions', coalesce((
      select json_agg(json_build_object(
        'id', id, 'invoice_number', invoice_number, 'cashier_id', cashier_id,
        'total_amount', total_amount, 'payment_amount', payment_amount,
        'change_amount', change_amount, 'created_at', created_at,
        'source', source, 'status', status
      ))
      from (select * from public.transactions order by created_at desc limit 8) sub
    ), '[]'::json)
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.get_dashboard_stats() to authenticated;
