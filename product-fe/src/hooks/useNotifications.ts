import { useCallback, useEffect, useRef } from 'react'
import { getSupabaseClient } from '../services/supabase'
import { buildNotifications, fetchNotificationSources } from '../services/notifications'
import { useNotificationStore } from '../stores/notificationStore'

export function useNotifications(enabled: boolean) {
  const setItems = useNotificationStore((s) => s.setItems)
  const itemsRef = useRef(useNotificationStore.getState().items)

  useEffect(() => {
    return useNotificationStore.subscribe((s) => {
      itemsRef.current = s.items
    })
  }, [])

  const refresh = useCallback(async () => {
    try {
      const res = await fetchNotificationSources()
      if (res.error && res.products.length === 0 && res.batches.length === 0) return
      const next = buildNotifications(res.products, res.batches)
      const readKeys = new Set(itemsRef.current.filter((i) => i.read).map((i) => i.dedupe_key))
      setItems(next.map((n) => ({ ...n, read: readKeys.has(n.dedupe_key) ? true : n.read })))
    } catch {
      // jangan crash UI jika fetch/realtime gagal
    }
  }, [setItems])

  useEffect(() => {
    if (!enabled) return
    void refresh()
    try {
      const client = getSupabaseClient()
      const channel = client
        .channel('admin-notifications')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => { void refresh() })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'batches' }, () => { void refresh() })
        .subscribe()
      return () => { void client.removeChannel(channel) }
    } catch {
      return
    }
  }, [enabled, refresh])

  return { refresh }
}
