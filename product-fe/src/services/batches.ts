import type { Batch } from '../types'
import { getSupabaseClient } from './supabase'

export interface BatchInput {
  product_id: string
  quantity: number
  expiry_date: string
  note?: string | null
}

export async function listBatches(): Promise<{ data: Batch[] | null; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client
      .from('batches')
      .select('*, products ( id, name )')
      .order('expiry_date', { ascending: true })
    if (error) return { data: null, error: error.message }
    return { data: (data as Batch[]) ?? [], error: null }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
}

export async function createBatch(input: BatchInput): Promise<{ error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { data: profile } = await client.from('profiles').select('id').eq('user_id', (await client.auth.getUser()).data.user?.id ?? '').maybeSingle()
    const { error } = await client.from('batches').insert({
      ...input,
      note: input.note || null,
      created_by: (profile as { id?: string } | null)?.id ?? null,
    })
    if (error) return { error: error.message }
    return { error: null }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

export async function updateBatch(id: string, input: Partial<BatchInput>): Promise<{ error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { error } = await client.from('batches').update({ ...input, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) return { error: error.message }
    return { error: null }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

export async function deleteBatch(id: string): Promise<{ error: string | null }> {
  try {
    const client = getSupabaseClient()
    const { error } = await client.from('batches').delete().eq('id', id)
    if (error) return { error: error.message }
    return { error: null }
  } catch (e) {
    return { error: (e as Error).message }
  }
}
