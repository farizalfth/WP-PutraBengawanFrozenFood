import { useEffect, useMemo, useState } from 'react'
import { ClipboardCheck, RefreshCw } from 'lucide-react'
import type { Product, StockLog } from '../../types'
import { listProducts } from '../../services/products'
import { createStockOpname, listStockLogs } from '../../services/stockLogs'
import { formatDateTime } from '../../utils/format'
import { Button } from '../../components/ui/Button'
import { Spinner, StateMessage } from '../../components/ui/StateMessage'
import { AdminCard, AdminPageHeader, TableShell, Td, Th } from '../../components/admin/AdminShared'
import { Field, Input, Select, Textarea } from '../../components/ui/FormControls'
import { useToast } from '../../stores/toastStore'

export function AdminStockOpnamePage() {
  const toast = useToast()
  const [products, setProducts] = useState<Product[]>([])
  const [logs, setLogs] = useState<StockLog[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [productId, setProductId] = useState('')
  const [actual, setActual] = useState('')
  const [reason, setReason] = useState('')
  const [filterProduct, setFilterProduct] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const selected = useMemo(() => products.find((p) => p.id === productId) ?? null, [products, productId])
  const diff = selected && actual !== '' ? Number(actual) - selected.stock : null

  const load = async () => {
    setLoading(true)
    const [p, l] = await Promise.all([listProducts(), listStockLogs({ productId: filterProduct || undefined, from: from || undefined, to: to ? `${to}T23:59:59` : undefined })])
    if (p.data) setProducts(p.data)
    if (l.data) setLogs(l.data)
    setLoading(false)
  }
  useEffect(() => { void load() }, []) // eslint-disable-line

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!productId) { toast.error('Pilih produk.'); return }
    const n = Number(actual)
    if (!Number.isInteger(n) || n < 0) { toast.error('Stok fisik harus angka >= 0.'); return }
    if (!reason.trim()) { toast.error('Alasan wajib diisi.'); return }
    setSaving(true)
    const res = await createStockOpname({ product_id: productId, actual_stock: n, reason: reason.trim() })
    setSaving(false)
    if (res.error) { toast.error(res.error); return }
    toast.success('Stok opname berhasil disimpan dan log dicatat.')
    setActual(''); setReason(''); setProductId('')
    void load()
  }

  return (
    <div>
      <AdminPageHeader title="Stok Opname" description="Bandingkan stok sistem dengan stok fisik, simpan penyesuaian, dan lihat riwayat log." />
      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
        <AdminCard className="p-5">
          <h2 className="font-display text-base font-bold text-black">Input Stok Opname</h2>
          <form onSubmit={submit} className="mt-4 space-y-4">
            <Field label="Produk"><Select value={productId} onChange={(e) => setProductId(e.target.value)} required><option value="">Pilih produk...</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} (stok: {p.stock})</option>)}</Select></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Stok Sistem"><Input value={selected ? String(selected.stock) : '-'} readOnly className="bg-navy-50" /></Field>
              <Field label="Stok Fisik"><Input type="number" min={0} value={actual} onChange={(e) => setActual(e.target.value)} required /></Field>
            </div>
            <Field label="Selisih"><Input value={diff === null ? '-' : (diff > 0 ? `+${diff}` : String(diff))} readOnly className="bg-navy-50" /></Field>
            <Field label="Alasan Penyesuaian"><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Contoh: barang rusak / selisih hitung fisik" required /></Field>
            <div className="flex justify-end"><Button type="submit" loading={saving}><ClipboardCheck className="h-4 w-4" /> Simpan Opname</Button></div>
          </form>
        </AdminCard>

        <AdminCard className="p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-black">Riwayat Log Stok</h2>
              <p className="text-xs text-neutral-500">Filter per produk/tanggal.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw className="h-3.5 w-3.5" /> Muat Ulang</Button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <Field label="Produk"><Select value={filterProduct} onChange={(e) => setFilterProduct(e.target.value)}><option value="">Semua produk</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            <Field label="Dari"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="Sampai"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
            <div className="flex items-end"><Button variant="secondary" onClick={() => void load()} className="w-full">Filter</Button></div>
          </div>
          <div className="mt-4">
            {loading ? <Spinner label="Memuat log..." /> : logs.length === 0 ? <StateMessage icon={<ClipboardCheck className="h-10 w-10" />} title="Belum ada log stok." /> : (
              <TableShell>
                <thead><tr><Th>Waktu</Th><Th>Produk</Th><Th>Tipe</Th><Th>Sebelum</Th><Th>Sesudah</Th><Th>Selisih</Th><Th>Alasan</Th></tr></thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <Td className="text-xs text-neutral-600">{formatDateTime(l.created_at)}</Td>
                      <Td className="font-semibold text-black">{l.products?.name ?? '-'}</Td>
                      <Td>{l.change_type}</Td>
                      <Td>{l.stock_before}</Td>
                      <Td>{l.stock_after}</Td>
                      <Td className={l.delta < 0 ? 'font-semibold text-red-600' : l.delta > 0 ? 'font-semibold text-emerald-700' : ''}>{l.delta > 0 ? `+${l.delta}` : l.delta}</Td>
                      <Td className="max-w-[260px] truncate text-neutral-600">{l.reason || '-'}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableShell>
            )}
          </div>
        </AdminCard>
      </div>
    </div>
  )
}
export default AdminStockOpnamePage
