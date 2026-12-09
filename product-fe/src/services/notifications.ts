import type { AppNotification, Batch, Product } from '../types'
import { NOTIFICATION_THRESHOLDS } from '../utils/constants'
import { getSupabaseClient } from './supabase'

function daysUntil(dateStr: string): number {
  const today = new Date(); today.setHours(0,0,0,0)
  const d = new Date(dateStr + 'T00:00:00')
  return Math.ceil((d.getTime() - today.getTime()) / 86400000)
}

export function buildNotifications(products: Product[], batches: Batch[]): AppNotification[] {
  const now = new Date().toISOString()
  const out: AppNotification[] = []

  for (const p of products) {
    if (p.stock <= 0) {
      out.push({
        id: `stock-out-${p.id}`,
        kind: 'out_of_stock',
        title: 'Stok habis',
        message: `${p.name} stoknya habis (0).`,
        created_at: now,
        read: false,
        product_id: p.id,
        href: '/admin/produk',
        dedupe_key: `out:${p.id}`,
      })
    } else if (p.stock <= NOTIFICATION_THRESHOLDS.LOW_STOCK) {
      out.push({
        id: `stock-low-${p.id}`,
        kind: 'low_stock',
        title: 'Stok menipis',
        message: `${p.name} tersisa ${p.stock} unit (ambang ${NOTIFICATION_THRESHOLDS.LOW_STOCK}).`,
        created_at: now,
        read: false,
        product_id: p.id,
        href: '/admin/produk',
        dedupe_key: `low:${p.id}:${p.stock}`,
      })
    }
  }

  for (const b of batches) {
    const diff = daysUntil(b.expiry_date)
    const name = b.products?.name ?? 'Produk'
    if (diff < 0) {
      out.push({
        id: `batch-expired-${b.id}`,
        kind: 'expired',
        title: 'Batch kedaluwarsa',
        message: `${name} (batch ${b.id.slice(0, 8)}) sudah kedaluwarsa (${Math.abs(diff)} hari lalu).`,
        created_at: now,
        read: false,
        product_id: b.product_id,
        batch_id: b.id,
        href: '/admin/batch',
        dedupe_key: `expired:${b.id}:${b.expiry_date}`,
      })
    } else if (diff <= NOTIFICATION_THRESHOLDS.EXPIRY_SOON_DAYS) {
      out.push({
        id: `batch-soon-${b.id}`,
        kind: 'expiry_soon',
        title: 'Mendekati kedaluwarsa',
        message: `${name} (batch ${b.id.slice(0, 8)}) kedaluwarsa dalam ${diff} hari (${b.expiry_date}).`,
        created_at: now,
        read: false,
        product_id: b.product_id,
        batch_id: b.id,
        href: '/admin/batch',
        dedupe_key: `soon:${b.id}:${b.expiry_date}:${diff}`,
      })
    }
  }

  const rank: Record<AppNotification['kind'], number> = { out_of_stock: 0, expired: 1, expiry_soon: 2, low_stock: 3 }
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || a.message.localeCompare(b.message))
}

export async function fetchNotificationSources(): Promise<{ products: Product[]; batches: Batch[]; error: string | null }> {
  try {
    const client = getSupabaseClient()
    const [p, b] = await Promise.all([
      client.from('products').select('id, barcode, name, description, category_id, price, stock, image_url, is_best_seller, created_at, updated_at'),
      client.from('batches').select('*, products ( id, name )'),
    ])
    if (p.error) return { products: [], batches: [], error: p.error.message }
    if (b.error) return { products: (p.data as Product[]) ?? [], batches: [], error: b.error.message }
    return { products: (p.data as Product[]) ?? [], batches: (b.data as Batch[]) ?? [], error: null }
  } catch (e) {
    return { products: [], batches: [], error: (e as Error).message }
  }
}
