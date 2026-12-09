import type { OrderStatus, Transaction, TransactionItem } from '../types'
import { getSupabaseClient } from './supabase'

export interface CreateWebOrderInput {
  order_number: string
  customer_name: string
  customer_phone: string
  address: string
  titik_lokasi?: string
  notes?: string
  delivery: string
  payment: string
  total_amount: number
  items: Array<{
    product_id: string
    name: string
    quantity: number
    price: number
    subtotal: number
  }>
}

export interface PublicOrder {
  id: string
  order_number: string
  created_at: string
  status: OrderStatus
  source: 'online'
  customer_name: string
  customer_phone: string
  address: string | null
  titik_lokasi: string | null
  notes: string | null
  delivery: string | null
  payment_method: string | null
  payment_proof_url: string | null
  payment_confirmed_at: string | null
  total_amount: number
  items: Array<{
    product_id: string
    name: string
    quantity: number
    price: number
    subtotal: number
  }>
}

export async function createWebOrder(
  input: CreateWebOrderInput,
): Promise<{ id: string | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client.rpc('create_online_order', {
      p_order_number: input.order_number,
      p_customer_name: input.customer_name,
      p_customer_phone: input.customer_phone,
      p_address: input.address,
      p_titik_lokasi: input.titik_lokasi ?? null,
      p_notes: input.notes ?? '',
      p_delivery: input.delivery,
      p_payment_method: input.payment,
      p_total_amount: input.total_amount,
      p_items: input.items.map((i) => ({
        product_id: i.product_id,
        name: i.name,
        quantity: i.quantity,
        price: i.price,
        subtotal: i.subtotal,
      })) as never,
    })
    if (error) return { id: null, error: error.message }
    const payload = data as { id?: string } | null
    return { id: payload?.id ?? null, error: null }
  } catch (e) {
    return { id: null, error: (e as Error).message }
  }
}

export async function getWebOrderByNumber(
  orderNumber: string,
): Promise<{ data: PublicOrder | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client.rpc('get_order_public', {
      p_order_number: orderNumber,
    })
    if (error) return { data: null, error: error.message }
    return { data: (data as PublicOrder | null) ?? null, error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function confirmWebOrderPayment(
  orderNumber: string,
  proofUrl: string,
): Promise<{ error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { error } = await client.rpc('confirm_online_payment', {
      p_order_number: orderNumber,
      p_payment_proof_url: proofUrl,
    })
    if (error) return { error: error.message }
    return { error: null }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

export async function listWebOrders(): Promise<{
  data: Transaction[] | null
  error: string | null
}> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client
      .from('transactions')
      .select('*, profiles ( id, name )')
      .eq('source', 'online')
      .order('created_at', { ascending: false })
      .limit(300)
    if (error) return { data: null, error: error.message }
    return { data: (data as Transaction[]) ?? [], error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function listWebOrderItems(
  orderId: string,
): Promise<{ data: TransactionItem[] | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client
      .from('transaction_items')
      .select('*, products ( id, name, barcode )')
      .eq('transaction_id', orderId)
    if (error) return { data: null, error: error.message }
    return { data: (data as TransactionItem[]) ?? [], error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function updateWebOrderStatus(
  orderId: string,
  status: OrderStatus,
): Promise<{ error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { error } = await client.rpc('admin_update_online_order_status', {
      p_order_id: orderId,
      p_new_status: status,
    })
    if (error) return { error: error.message }
    return { error: null }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

export async function deleteWebOrder(orderId: string): Promise<{ error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { error } = await client.from('transactions').delete().eq('id', orderId).eq('source', 'online')
    if (error) return { error: error.message }
    return { error: null }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

// Compat export names used by existing page
export type { PublicOrder as WebOrder }
