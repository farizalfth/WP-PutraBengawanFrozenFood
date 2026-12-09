import { Bell, CheckCheck, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AdminCard, AdminPageHeader } from '../../components/admin/AdminShared'
import { Button } from '../../components/ui/Button'
import { StateMessage } from '../../components/ui/StateMessage'
import { useNotificationStore } from '../../stores/notificationStore'
import { cn } from '../../lib/utils'

const kindStyle = {
  out_of_stock: 'border-red-200 bg-red-50 text-red-800',
  expired: 'border-red-200 bg-red-50 text-red-800',
  expiry_soon: 'border-amber-200 bg-amber-50 text-amber-800',
  low_stock: 'border-orange-200 bg-orange-50 text-orange-800',
} as const

const kindLabel = {
  out_of_stock: 'Stok Habis',
  expired: 'Kedaluwarsa',
  expiry_soon: 'Mendekati Kedaluwarsa',
  low_stock: 'Stok Menipis',
} as const

export function AdminNotificationsPage() {
  const items = useNotificationStore((s) => s.items)
  const markRead = useNotificationStore((s) => s.markRead)
  const markAllRead = useNotificationStore((s) => s.markAllRead)

  return (
    <div>
      <AdminPageHeader
        title="Notifikasi"
        description="Peringatan stok menipis/habis dan batch kedaluwarsa. Update otomatis (Realtime) saat data berubah."
        action={items.length > 0 ? <Button variant="outline" onClick={markAllRead}><CheckCheck className="h-4 w-4" /> Tandai semua dibaca</Button> : undefined}
      />
      <AdminCard className="p-4">
        {items.length === 0 ? (
          <StateMessage icon={<Bell className="h-10 w-10" />} title="Tidak ada notifikasi." description="Semua stok dan batch dalam kondisi aman." />
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <div key={n.id} className={cn('rounded-2xl border p-4', kindStyle[n.kind], n.read && 'opacity-70')}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">{kindLabel[n.kind]}</span>
                      {!n.read && <span className="h-2 w-2 rounded-full bg-red-500" />}
                    </div>
                    <p className="mt-2 text-sm font-bold">{n.title}</p>
                    <p className="mt-1 text-sm">{n.message}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {n.href && <Link to={n.href} onClick={() => markRead(n.id)} className="inline-flex items-center gap-1 rounded-lg bg-white/70 px-3 py-1.5 text-xs font-semibold hover:bg-white"><ExternalLink className="h-3.5 w-3.5" /> Buka</Link>}
                    {!n.read && <button type="button" onClick={() => markRead(n.id)} className="rounded-lg bg-white/70 px-3 py-1.5 text-xs font-semibold hover:bg-white">Tandai dibaca</button>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminCard>
    </div>
  )
}
export default AdminNotificationsPage
