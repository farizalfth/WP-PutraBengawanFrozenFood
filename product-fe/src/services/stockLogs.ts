import type { StockLog } from '../types'
import { getSupabaseClient } from './supabase'

export async function listStockLogs(filter?: { productId?: string; from?: string; to?: string }): Promise<{ data: StockLog[] | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    let q = client.from('stock_logs').select('*, products(id,name), profiles:created_by(id,name)').order('created_at', { ascending: false }).limit(500)
    if (filter?.productId) q = q.eq('product_id', filter.productId)
    if (filter?.from) q = q.gte('created_at', filter.from)
    if (filter?.to) q = q.lte('created_at', filter.to)
    const { data, error } = await q
    if (error) return { data: null, error: error.message }
    return { data: (data as StockLog[]) ?? [], error: null }
  } catch (e) { return { data: null, error: (e as Error).message } }
}

export async function createStockOpname(input: { product_id: string; actual_stock: number; reason: string }): Promise<{ error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { error } = await client.rpc('adjust_stock_opname', {
      p_product_id: input.product_id,
      p_actual_stock: input.actual_stock,
      p_reason: input.reason,
    })
    if (error) return { error: error.message }
    return { error: null }
  } catch (e) { return { error: (e as Error).message } }
}
