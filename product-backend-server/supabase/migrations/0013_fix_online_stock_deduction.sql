-- ============================================================
-- Migration 0013: Fix KF-08 - deduct stock atomically on online order creation
-- ------------------------------------------------------------
-- Rule: stock reduction happens in DB RPC atomically when transaction is created.
-- Online orders now deduct stock at creation (status menunggu_pembayaran).
-- Admin cancel restores stock via admin_update_online_order_status (existing).
-- ============================================================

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
    where id = v_product_id
    for update;

    if v_current_stock is null then
      raise exception 'Produk tidak ditemukan';
    end if;
    if v_current_stock < v_quantity then
      raise exception 'Stok "%" tidak mencukupi (tersisa %, diminta %).', coalesce(v_name, 'produk'), v_current_stock, v_quantity;
    end if;

    insert into public.transaction_items (transaction_id, product_id, quantity, price, subtotal)
    values (v_transaction_id, v_product_id, v_quantity, v_price, v_subtotal);

    update public.products
      set stock = stock - v_quantity,
          updated_at = now()
    where id = v_product_id;

    insert into public.stock_logs (
      product_id, change_type, stock_before, stock_after, delta, reason, source, reference_id, created_by
    ) values (
      v_product_id, 'sale', v_current_stock, v_current_stock - v_quantity, -v_quantity,
      'Pesanan online ' || p_order_number, 'online', v_transaction_id, null
    );
  end loop;

  return json_build_object(
    'id', v_transaction_id,
    'order_number', p_order_number,
    'status', 'menunggu_pembayaran'
  );
end;
$$;

grant execute on function public.create_online_order(text, text, text, text, text, text, text, text, integer, jsonb) to anon, authenticated;

-- Adjust admin_update_online_order_status: stock may already be deducted at creation.
-- Keep existing behavior: deduct only if not deducted; restore on cancel if deducted.
-- No change needed, but ensure it doesn't double-deduct (it checks stock_logs). 
