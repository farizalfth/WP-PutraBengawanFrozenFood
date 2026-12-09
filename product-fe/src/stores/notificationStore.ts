import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AppNotification } from '../types'

interface NotificationState {
  items: AppNotification[]
  setItems: (items: AppNotification[]) => void
  markRead: (id: string) => void
  markAllRead: () => void
  clear: () => void
}

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set, get) => ({
      items: [],
      setItems: (items) => set({ items }),
      markRead: (id) => set({ items: get().items.map((n) => n.id === id ? { ...n, read: true } : n) }),
      markAllRead: () => set({ items: get().items.map((n) => ({ ...n, read: true })) }),
      clear: () => set({ items: [] }),
    }),
    { name: 'pbf-admin-notifications', version: 1 },
  ),
)
