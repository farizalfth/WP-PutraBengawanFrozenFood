import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CalendarClock, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import type { Batch, Product } from '../../types'
import { createBatch, deleteBatch, listBatches, updateBatch } from '../../services/batches'
import { listProducts } from '../../services/products'
import { NOTIFICATION_THRESHOLDS } from '../../utils/constants'
import { formatDate } from '../../utils/format'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import { Spinner, StateMessage } from '../../components/ui/StateMessage'
import { AdminCard, AdminPageHeader, TableShell, Td, Th } from '../../components/admin/AdminShared'
import { Field, Input, Select, Textarea } from '../../components/ui/FormControls'
import { useToast } from '../../stores/toastStore'
import { cn } from '../../lib/utils'

interface FormState { product_id: string; quantity: string; expiry_date: string; note: string }
const empty: FormState = { product_id: '', quantity: '', expiry_date: '', note: '' }

function expiryStatus(dateStr: string) {
  const today = new Date(); today.setHours(0,0,0,0)
  const d = new Date(dateStr + 'T00:00:00')
  const diffDays = Math.ceil((d.getTime() - today.getTime()) / 86400000)
  if (diffDays < 0) return { label: 'Sudah kedaluwarsa', className: 'bg-red-100 text-red-800', row: 'bg-red-50/50', diffDays }
  if (diffDays <= NOTIFICATION_THRESHOLDS.EXPIRY_SOON_DAYS) return { label: `Mendekati kedaluwarsa (${diffDays} hari)`, className: 'bg-amber-100 text-amber-800', row: 'bg-amber-50/50', diffDays }
  return { label: 'Normal', className: 'bg-emerald-100 text-emerald-800', row: '', diffDays }
}

export function AdminBatchesPage() {
  const toast = useToast()
  const [batches, setBatches] = useState<Batch[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Batch | null>(null)
  const [form, setForm] = useState<FormState>(empty)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Batch | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = async () => {
    setLoading(true); setError(null)
    const [b, p] = await Promise.all([listBatches(), listProducts()])
    if (b.error) setError(b.error); else setBatches(b.data ?? [])
    if (p.data) setProducts(p.data)
    setLoading(false)
  }
  useEffect(() => { void load() }, [])

  const summary = useMemo(() => {
    let expired = 0, soon = 0
    for (const b of batches) { const s = expiryStatus(b.expiry_date); if (s.diffDays < 0) expired++; else if (s.diffDays <= NOTIFICATION_THRESHOLDS.EXPIRY_SOON_DAYS) soon++ }
    return { expired, soon, total: batches.length }
  }, [batches])

  const openCreate = () => { setEditing(null); setForm(empty); setModalOpen(true) }
  const openEdit = (b: Batch) => { setEditing(b); setForm({ product_id: b.product_id, quantity: String(b.quantity), expiry_date: b.expiry_date, note: b.note ?? '' }); setModalOpen(true) }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.product_id) { toast.error('Pilih produk.'); return }
    const qty = Number(form.quantity)
    if (!Number.isFinite(qty) || qty < 0) { toast.error('Jumlah batch tidak valid.'); return }
    if (!form.expiry_date) { toast.error('Tanggal kedaluwarsa wajib diisi.'); return }
    setSaving(true)
    const payload = { product_id: form.product_id, quantity: qty, expiry_date: form.expiry_date, note: form.note.trim() || null }
    const res = editing ? await updateBatch(editing.id, payload) : await createBatch(payload)
    setSaving(false)
    if (res.error) { toast.error(res.error); return }
    toast.success(editing ? 'Batch diperbarui.' : 'Batch ditambahkan.')
    setModalOpen(false); void load()
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    const res = await deleteBatch(deleteTarget.id)
    setDeleting(false)
    if (res.error) { toast.error(res.error); return }
    toast.success('Batch dihapus.')
    setDeleteTarget(null); void load()
  }

  return (
    <div>
      <AdminPageHeader title="Batch & Kedaluwarsa" description="Catat batch produk dan pantau tanggal kedaluwarsa. (Tanpa FEFO / tanpa reorder point.)"
        action={<Button onClick={openCreate}><Plus className="h-4 w-4" /> Tambah Batch</Button>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-navy-100 bg-white p-4"><p className="text-xs font-semibold text-neutral-500">Total Batch</p><p className="mt-1 text-2xl font-extrabold text-black">{summary.total}</p></div>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4"><p className="text-xs font-semibold text-amber-700">Mendekati Kedaluwarsa</p><p className="mt-1 text-2xl font-extrabold text-amber-800">{summary.soon}</p></div>
        <div className="rounded-2xl border border-red-100 bg-red-50 p-4"><p className="text-xs font-semibold text-red-700">Sudah Kedaluwarsa</p><p className="mt-1 text-2xl font-extrabold text-red-800">{summary.expired}</p></div>
      </div>

      <AdminCard>
        {loading && <Spinner label="Memuat batch..." />}
        {error && <StateMessage icon={<RefreshCw className="h-10 w-10" />} title={error} action={<Button variant="outline" size="sm" onClick={load}><RefreshCw className="h-3.5 w-3.5" /> Coba Lagi</Button>} />}
        {!loading && !error && batches.length === 0 && <StateMessage icon={<CalendarClock className="h-10 w-10" />} title="Belum ada batch." description="Tambahkan batch saat barang masuk untuk memantau tanggal kedaluwarsa." />}
        {!loading && !error && batches.length > 0 && (
          <TableShell>
            <thead><tr><Th>Produk</Th><Th>Jumlah</Th><Th>Tgl. Kedaluwarsa</Th><Th>Status</Th><Th>Catatan</Th><Th className="text-right">Aksi</Th></tr></thead>
            <tbody>
              {batches.map((b) => {
                const st = expiryStatus(b.expiry_date)
                return (
                  <tr key={b.id} className={cn('transition-colors hover:bg-navy-50/40', st.row)}>
                    <Td className="font-semibold text-black">{b.products?.name ?? '-'}</Td>
                    <Td>{b.quantity}</Td>
                    <Td>{formatDate(b.expiry_date)}</Td>
                    <Td><span className={cn('inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold', st.className)}>{st.diffDays < 0 ? <AlertTriangle className="mr-1 h-3 w-3" /> : null}{st.label}</span></Td>
                    <Td className="max-w-[220px] truncate text-neutral-600">{b.note || '-'}</Td>
                    <Td className="text-right">
                      <button type="button" onClick={() => openEdit(b)} className="inline-flex items-center gap-1 rounded-lg bg-navy-50 px-3 py-1.5 text-xs font-semibold text-black hover:bg-navy-100"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                      <button type="button" onClick={() => setDeleteTarget(b)} className="ml-1.5 inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100"><Trash2 className="h-3.5 w-3.5" /> Hapus</button>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </TableShell>
        )}
      </AdminCard>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Batch' : 'Tambah Batch'} size="md">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Produk">
            <Select value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })} required>
              <option value="">Pilih produk...</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Jumlah (unit)"><Input type="number" min={0} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required /></Field>
            <Field label="Tanggal Kedaluwarsa"><Input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} required /></Field>
          </div>
          <Field label="Catatan (opsional)"><Textarea rows={3} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Contoh: barang masuk dari supplier A" /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit" loading={saving}>{editing ? 'Simpan Perubahan' : 'Tambah Batch'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleteTarget)} title="Hapus Batch?" description="Data batch akan dihapus." confirmText="Hapus" loading={deleting} onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  )
}

export default AdminBatchesPage
