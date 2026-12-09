import { useEffect, useState } from 'react'
import {
  Check,
  Eye,
  MapPin,
  MessageCircle,
  PackageCheck,
  RefreshCw,
  Trash2,
  UserRound,
} from 'lucide-react'
import type { OrderStatus, Transaction, TransactionItem } from '../../types'
import {
  deleteWebOrder,
  listWebOrderItems,
  listWebOrders,
  updateWebOrderStatus,
} from '../../services/webOrders'
import { formatDateTime, formatInvoiceDate, formatRupiah } from '../../utils/format'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import { Spinner, StateMessage } from '../../components/ui/StateMessage'
import {
  AdminPageHeader,
  AdminCard,
  TableShell,
  Th,
  Td,
} from '../../components/admin/AdminShared'
import { useAuthStore } from '../../stores/authStore'
import { useToast } from '../../stores/toastStore'
import { Field, Input } from '../../components/ui/FormControls'
import { cn } from '../../lib/utils'

const deliveryLabels: Record<string, string> = {
  pickup: 'Ambil di Toko',
  gojek: 'Dikirim Gojek / GoSend',
  shopee: 'Dikirim ShopeeFood',
  courier: 'Kurir Lain / Ekspedisi',
}

const paymentLabels: Record<string, string> = {
  qris: 'QR Code (QRIS)',
  transfer: 'Transfer Bank',
  cash: 'Tunai / COD',
}

const statusOptions: { value: OrderStatus; label: string; active: string; inactive: string }[] = [
  { value: 'menunggu_pembayaran', label: 'Menunggu Bayar', active: 'bg-amber-100 text-amber-800', inactive: 'hover:bg-amber-50' },
  { value: 'menunggu_verifikasi', label: 'Menunggu Verifikasi', active: 'bg-orange-100 text-orange-800', inactive: 'hover:bg-orange-50' },
  { value: 'diproses', label: 'Diproses', active: 'bg-sky-100 text-sky-800', inactive: 'hover:bg-sky-50' },
  { value: 'selesai', label: 'Selesai', active: 'bg-emerald-100 text-emerald-800', inactive: 'hover:bg-emerald-50' },
  { value: 'dibatalkan', label: 'Dibatalkan', active: 'bg-red-100 text-red-800', inactive: 'hover:bg-red-50' },
]

const statusLabels: Record<OrderStatus, string> = {
  menunggu_pembayaran: 'Menunggu Pembayaran',
  menunggu_verifikasi: 'Menunggu Verifikasi',
  diproses: 'Diproses',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
}

export function AdminWebOrdersPage() {
  const [orders, setOrders] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all')
  const [query, setQuery] = useState('')

  const [detailOrder, setDetailOrder] = useState<Transaction | null>(null)
  const [detailItems, setDetailItems] = useState<TransactionItem[]>([])
  const [detailLoading, setDetailLoading] = useState(false)

  const [deleteOrder, setDeleteOrder] = useState<Transaction | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null)
  

  const profile = useAuthStore((s) => s.profile)
  const toast = useToast()

  const fetchData = async () => {
    setLoading(true)
    setError(null)
    const res = await listWebOrders()
    if (res.error) {
      setError('Gagal mengambil data pesanan online.')
    } else {
      setOrders(res.data ?? [])
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchData()
  }, [])

  const filteredOrders = orders.filter((o) => {
    const okStatus = statusFilter === 'all' ? true : o.status === statusFilter
    const q = query.trim().toLowerCase()
    const okQ = !q || o.invoice_number.toLowerCase().includes(q) || (o.customer_name ?? '').toLowerCase().includes(q) || (o.customer_phone ?? '').toLowerCase().includes(q)
    return okStatus && okQ
  })
  const totalAll = filteredOrders.reduce((s, o) => s + (o.total_amount ?? 0), 0)

  const openDetail = async (o: Transaction) => {
    setDetailOrder(o)
    setDetailLoading(true)
    setDetailItems([])
    const res = await listWebOrderItems(o.id)
    setDetailItems(res.data ?? [])
    setDetailLoading(false)
  }

  const handleStatus = async (o: Transaction, status: OrderStatus) => {
    setStatusUpdatingId(o.id)
    const res = await updateWebOrderStatus(o.id, status)
    setStatusUpdatingId(null)
    if (res.error) {
      toast.error(res.error)
      return
    }
    toast.success(`Pesanan ${o.invoice_number} ditandai "${statusLabels[status]}".`)
    setOrders((prev) =>
      prev.map((p) => (p.id === o.id ? { ...p, status } : p)),
    )
    if (detailOrder?.id === o.id) setDetailOrder({ ...detailOrder, status })
  }


  const handleDelete = async () => {
    if (!deleteOrder) return
    setDeleting(true)
    const res = await deleteWebOrder(deleteOrder.id)
    setDeleting(false)
    if (res.error) {
      toast.error(res.error)
      return
    }
    toast.success(`Pesanan ${deleteOrder.invoice_number} dihapus.`)
    setDeleteOrder(null)
    fetchData()
  }

  return (
    <div>
      <AdminPageHeader
        title="Pesanan Online"
        description="Daftar pesanan yang dibuat dari website toko."
      />

      <AdminCard>
        <div className="flex flex-wrap items-end gap-3 border-b border-navy-100 p-4">
          <Field label="Cari (invoice/nama/HP)"><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="PBFF-... / nama" className="w-56" /></Field>
          <Field label="Status">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)} className="w-full rounded-xl border border-navy-200 bg-white px-3 py-2.5 text-sm text-black outline-none">
              <option value="all">Semua status</option>
              {statusOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
          <Button variant="outline" onClick={() => { setQuery(''); setStatusFilter('all') }}>Reset</Button>
        </div>
        {loading && <Spinner label="Memuat pesanan..." />}

        {error && (
          <StateMessage
            icon={<PackageCheck className="h-10 w-10" />}
            title={error}
            action={
              <Button variant="outline" size="sm" onClick={fetchData}>
                <RefreshCw className="h-3.5 w-3.5" /> Coba Lagi
              </Button>
            }
          />
        )}

        {!loading && !error && (
          <>
            <div className="flex items-center justify-between border-b border-navy-50 px-4 py-3">
              <p className="text-xs font-semibold text-neutral-500">
                {filteredOrders.length} pesanan online
              </p>
              <p className="text-sm font-bold text-black">
                Total: {formatRupiah(totalAll)}
              </p>
            </div>

            {filteredOrders.length === 0 ? (
              <StateMessage
                icon={<PackageCheck className="h-10 w-10" />}
                title="Belum ada pesanan online."
                description="Pesanan dari website akan muncul di sini setelah kostumer buat checkout."
              />
            ) : (
              <TableShell>
                <thead>
                  <tr>
                    <Th>No. Pesanan</Th>
                    <Th>Tanggal</Th>
                    <Th>Kostumer</Th>
                    <Th>Pengiriman</Th>
                    <Th>Bayar</Th>
                    <Th>Tot</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Aksi</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((o) => (
                    <tr key={o.id} className="transition-colors hover:bg-navy-50/40">
                      <Td className="font-mono text-xs font-bold">{o.invoice_number}</Td>
                      <Td className="text-xs text-neutral-600">{formatDateTime(o.created_at)}</Td>
                      <Td className="font-semibold text-black">{o.customer_name}</Td>
                      <Td className="text-black">{deliveryLabels[o.delivery ?? ''] ?? (o.delivery ?? '-')}</Td>
                      <Td className="text-black">
                        {paymentLabels[o.payment_method ?? ''] ?? (o.payment_method ?? '-')}
                        {o.payment_proof_url && (
                          <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <Check className="h-3 w-3" /> Bukti
                          </span>
                        )}
                      </Td>
                      <Td className="font-bold text-black">{formatRupiah(o.total_amount ?? 0)}</Td>
                      <Td>
                        <select
                          value={o.status}
                          disabled={statusUpdatingId === o.id}
                          onChange={(e) => handleStatus(o, e.target.value as OrderStatus)}
                          className="rounded-lg border border-navy-200 bg-white px-2 py-1.5 text-xs font-semibold text-black"
                        >
                          {statusOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </Td>
                      <Td className="text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(o)}
                          className="inline-flex items-center gap-1 rounded-lg bg-navy-50 px-3 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-navy-100"
                        >
                          <Eye className="h-3.5 w-3.5" /> Detail
                        </button>

                        {profile?.role === 'admin' && (
                          <button
                            type="button"
                            onClick={() => setDeleteOrder(o)}
                            className="ml-1.5 inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Hapus
                          </button>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableShell>
            )}
          </>
        )}
      </AdminCard>

      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={detailOrder?.invoice_number ?? ''}
        subtitle={detailOrder ? formatInvoiceDate(detailOrder.created_at) : ''}
        size="lg"
      >
        {detailOrder && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <div>
                <span className="text-neutral-500">Kostumer: </span>
                <span className="font-semibold text-black">{detailOrder.customer_name ?? '-'}</span>
              </div>
              <div>
                <span className="text-neutral-500">No. HP: </span>
                <span className="font-semibold text-black">{detailOrder.customer_phone ?? '-'}</span>
              </div>
              <div>
                <span className="text-neutral-500">Status: </span>
                <span className="font-semibold text-black">{statusLabels[detailOrder.status]}</span>
              </div>
              <div>
                <span className="text-neutral-500">Total: </span>
                <span className="font-bold text-black">
                  {formatRupiah(detailOrder.total_amount ?? 0)}
                </span>
              </div>
              <span
                className={cn(
                  'ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold',
                  statusOptions.find((s) => s.value === detailOrder.status)?.active,
                )}
              >
                <Check className="h-3.5 w-3.5" />
                {statusLabels[detailOrder.status]}
              </span>
            </div>

            <div className="flex flex-col gap-2.5 text-sm">
              {detailOrder.address && (
                <div className="flex items-start gap-1.5 text-navy-600">
                  <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                  <span className="break-words">
                    <span className="font-semibold text-black">Alamat: </span>
                    {detailOrder.address}
                  </span>
                </div>
              )}
              {detailOrder.titik_lokasi && (
                <div className="flex items-start gap-1.5 text-navy-600">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                  <span className="break-all">
                    <span className="font-semibold text-black">Titik Lokasi: </span>
                    <a
                      href={detailOrder.titik_lokasi}
                      target="_blank"
                      rel="noreferrer"
                      className="underline text-royal-600 hover:text-royal-800"
                    >
                      {detailOrder.titik_lokasi}
                    </a>
                  </span>
                </div>
              )}
              {detailOrder.notes && (
                <div className="flex items-start gap-1.5 text-navy-600">
                  <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                  <span className="break-words whitespace-pre-line">
                    <span className="font-semibold text-black">Catatan: </span>
                    {detailOrder.notes}
                  </span>
                </div>
              )}
              {detailOrder.payment_confirmed_at && (
                <div className="flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">
                  <Check className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="font-semibold">Bukti pembayaran sudah diunggah.</span>
                </div>
              )}
            </div>

            <h3 className="border-t border-navy-100 pt-3 text-sm font-bold text-black">
              Item Pembelian
            </h3>
            {detailLoading ? (
              <Spinner label="Memuat item..." />
            ) : detailItems.length === 0 ? (
              <p className="rounded-xl bg-navy-50 py-3 text-center text-sm text-neutral-500">
                Tidak ada data item.
              </p>
            ) : (
              <TableShell>
                <thead>
                  <tr>
                    <Th>Produk</Th>
                    <Th>Harga</Th>
                    <Th>Qty</Th>
                    <Th className="text-right">Subtotal</Th>
                  </tr>
                </thead>
                <tbody>
                  {detailItems.map((item) => (
                    <tr key={item.id}>
                      <Td className="font-semibold text-black">{item.products?.name ?? '-'}</Td>
                      <Td>{formatRupiah(item.price)}</Td>
                      <Td>{item.quantity}</Td>
                      <Td className="text-right font-bold text-black">
                        {formatRupiah(item.subtotal)}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableShell>
            )}
            {detailOrder.payment_proof_url && (
              <div>
                <p className="mb-2 text-sm font-semibold text-black">Bukti Pembayaran</p>
                <a href={detailOrder.payment_proof_url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-navy-100">
                  <img src={detailOrder.payment_proof_url} alt="Bukti pembayaran" className="max-h-80 w-full object-contain bg-navy-50" />
                </a>
              </div>
            )}
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div><span className="text-neutral-500">Alamat: </span><span className="font-medium text-black">{detailOrder.address || '-'}</span></div>
              <div><span className="text-neutral-500">Pengiriman: </span><span className="font-medium text-black">{deliveryLabels[detailOrder.delivery ?? ''] ?? (detailOrder.delivery ?? '-')}</span></div>
              <div><span className="text-neutral-500">Pembayaran: </span><span className="font-medium text-black">{paymentLabels[detailOrder.payment_method ?? ''] ?? (detailOrder.payment_method ?? '-')}</span></div>
              <div><span className="text-neutral-500">Catatan: </span><span className="font-medium text-black">{detailOrder.notes || '-'}</span></div>
            </div>
          </div>
        )}
      </Modal>


      <ConfirmDialog
        open={Boolean(deleteOrder)}
        title="Hapus Pesanan?"
        description={`Pesanan ${deleteOrder?.invoice_number ?? ''} akan dihapus dari daftar pesanan online.`}
        confirmText="Hapus"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOrder(null)}
      />
    </div>
  )
}

export default AdminWebOrdersPage