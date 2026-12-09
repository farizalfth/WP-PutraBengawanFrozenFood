import type { OrderStatus, Transaction, TransactionItem } from '../types'
import { getSupabaseClient } from './supabase'

export interface TransactionItemInput {
  product_id: string
  quantity: number
  price: number
  subtotal: number
}

export interface CreateTransactionInput {
  invoice_number: string
  cashier_id: string
  total_amount: number
  payment_amount: number
  change_amount: number
  items: TransactionItemInput[]
}

export interface TransactionFilter {
  from?: string
  to?: string
  cashierId?: string
  invoice?: string
  source?: 'online' | 'kasir'
  status?: OrderStatus
}

export async function createTransaction(
  input: CreateTransactionInput,
): Promise<{ data: Transaction | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client.rpc('create_pos_transaction', {
      p_invoice_number: input.invoice_number,
      p_total_amount: input.total_amount,
      p_payment_amount: input.payment_amount,
      p_change_amount: input.change_amount,
      p_items:
        input.items.map((i) => ({
          product_id: i.product_id,
          quantity: i.quantity,
          price: i.price,
          subtotal: i.subtotal,
        })) as never,
    })
    if (error) return { data: null, error: error.message }
    return { data: data as Transaction, error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function listTransactions(
  filter?: TransactionFilter,
): Promise<{ data: Transaction[] | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    let query = client
      .from('transactions')
      .select('*, profiles ( id, name )')
      .order('created_at', { ascending: false })

    if (filter?.invoice) {
      query = query.ilike('invoice_number', `%${filter.invoice}%`)
    }
    if (filter?.cashierId) {
      query = query.eq('cashier_id', filter.cashierId)
    }
    if (filter?.source) {
      query = query.eq('source', filter.source)
    }
    if (filter?.status) {
      query = query.eq('status', filter.status)
    }
    if (filter?.from) {
      query = query.gte('created_at', filter.from)
    }
    if (filter?.to) {
      query = query.lte('created_at', filter.to)
    }

    const { data, error } = await query.limit(300)
    if (error) return { data: null, error: error.message }
    return { data: data as Transaction[], error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function getTransactionById(
  id: string,
): Promise<{ data: Transaction | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client
      .from('transactions')
      .select('*, profiles ( id, name )')
      .eq('id', id)
      .maybeSingle()
    if (error) return { data: null, error: error.message }
    return { data: (data as Transaction) ?? null, error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function getTransactionByInvoice(
  invoiceNumber: string,
): Promise<{ data: Transaction | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client
      .from('transactions')
      .select('*, profiles ( id, name )')
      .eq('invoice_number', invoiceNumber)
      .maybeSingle()
    if (error) return { data: null, error: error.message }
    return { data: (data as Transaction) ?? null, error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function getTransactionItems(
  transactionId: string,
): Promise<{ data: TransactionItem[] | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client
      .from('transaction_items')
      .select('*, products ( id, name, barcode )')
      .eq('transaction_id', transactionId)
    if (error) return { data: null, error: error.message }
    return { data: data as TransactionItem[], error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function deleteTransaction(
  transactionId: string,
): Promise<{ error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { error } = await client.rpc('delete_transaction', {
      p_transaction_id: transactionId,
    })
    if (error) return { error: error.message }
    return { error: null }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

export async function listOnlineOrders(filter?: {
  status?: OrderStatus
  from?: string
  to?: string
  q?: string
}): Promise<{ data: Transaction[] | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    let query = client
      .from('transactions')
      .select('*, profiles ( id, name )')
      .eq('source', 'online')
      .order('created_at', { ascending: false })

    if (filter?.status) query = query.eq('status', filter.status)
    if (filter?.from) query = query.gte('created_at', filter.from)
    if (filter?.to) query = query.lte('created_at', filter.to)
    if (filter?.q) query = query.or(`invoice_number.ilike.%${filter.q}%,customer_name.ilike.%${filter.q}%,customer_phone.ilike.%${filter.q}%`)

    const { data, error } = await query.limit(300)
    if (error) return { data: null, error: error.message }
    return { data: (data as Transaction[]) ?? [], error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function updateOnlineOrderStatus(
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

export interface DashboardStats {
  totalProducts: number
  totalCategories: number
  totalTransactions: number
  todayRevenue: number
  lowStockProducts: Array<{ id: string; name: string; stock: number; image_url: string | null }>
  recentTransactions: Transaction[]
}

export async function getDashboardStats(): Promise<{
  data: DashboardStats | null
  error: string | null
}> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client.rpc('get_dashboard_stats')
    if (error) return { data: null, error: error.message }
    return { data: data as DashboardStats, error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}
