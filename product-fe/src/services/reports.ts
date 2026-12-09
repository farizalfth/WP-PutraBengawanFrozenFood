import { getSupabaseClient } from './supabase'

export interface TopProductRow { product_id: string; name: string; qty: number; omzet: number }

export async function getTopProducts(filter: { from?: string; to?: string; source?: 'online' | 'kasir' | null }): Promise<{ data: TopProductRow[] | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client.rpc('get_sales_top_products', {
      p_from: filter.from ?? null,
      p_to: filter.to ?? null,
      p_source: filter.source ?? null,
    })
    if (error) return { data: null, error: error.message }
    return { data: (data as TopProductRow[]) ?? [], error: null }
  } catch (e) { return { data: null, error: (e as Error).message } }
}
