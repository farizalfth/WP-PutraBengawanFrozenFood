import { useEffect, useMemo, useState } from 'react'
import { Download, Printer, RefreshCw } from 'lucide-react'
import type { Transaction } from '../../types'
import { listTransactions } from '../../services/transactions'
import { getTopProducts, type TopProductRow } from '../../services/reports'
import { formatDate, formatRupiah } from '../../utils/format'
import { Button } from '../../components/ui/Button'
import { Spinner, StateMessage } from '../../components/ui/StateMessage'
import { AdminCard, AdminPageHeader, TableShell, Td, Th } from '../../components/admin/AdminShared'
import { Field, Input, Select } from '../../components/ui/FormControls'

type Period = 'daily' | 'weekly' | 'monthly' | 'custom'
type SourceFilter = 'all' | 'online' | 'kasir'

function startOfPeriod(period: Period): string {
  const d = new Date(); d.setHours(0,0,0,0)
  if (period === 'weekly') { const day = d.getDay(); const diff = (day === 0 ? 6 : day - 1); d.setDate(d.getDate() - diff) }
  if (period === 'monthly') d.setDate(1)
  return d.toISOString().slice(0,10)
}

export function AdminReportsPage() {
  const [period, setPeriod] = useState<Period>('daily')
  const [source, setSource] = useState<SourceFilter>('all')
  const [from, setFrom] = useState(startOfPeriod('daily'))
  const [to, setTo] = useState(new Date().toISOString().slice(0,10))
  const [rows, setRows] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [topProducts, setTopProducts] = useState<TopProductRow[]>([])

  const load = async () => {
    setLoading(true); setError(null)
    const fromIso = from ? `${from}T00:00:00` : undefined
    const toIso = to ? `${to}T23:59:59` : undefined
    const [res, top] = await Promise.all([
      listTransactions({ from: fromIso, to: toIso, source: source === 'all' ? undefined : source }),
      getTopProducts({ from: fromIso, to: toIso, source: source === 'all' ? null : source }),
    ])
    if (res.error) setError(res.error); else setRows((res.data ?? []).filter((t) => t.source === 'kasir' || ['diproses','selesai','menunggu_verifikasi','menunggu_pembayaran','dibatalkan'].includes(t.status)))
    if (top.data) setTopProducts(top.data)
    setLoading(false)
  }
  useEffect(() => { void load() }, []) // eslint-disable-line

  useEffect(() => { if (period !== 'custom') { setFrom(startOfPeriod(period)); setTo(new Date().toISOString().slice(0,10)) } }, [period])

  const filtered = useMemo(() => rows.filter((r) => source === 'all' ? true : r.source === source), [rows, source])
  const counted = useMemo(() => filtered.filter((r) => r.source === 'kasir' || r.status === 'selesai' || r.status === 'diproses'), [filtered])
  const totalSales = counted.reduce((s, r) => s + (r.total_amount ?? 0), 0)
  const txCount = counted.length
  const bySource = {
    kasir: counted.filter((r) => r.source === 'kasir').reduce((s,r)=>s+r.total_amount,0),
    online: counted.filter((r) => r.source === 'online').reduce((s,r)=>s+r.total_amount,0),
  }


  const exportCsv = () => {
    const header = ['Invoice','Tanggal','Sumber','Status','Pelanggan','Total','Metode']
    const lines = counted.map((r) => [r.invoice_number, r.created_at, r.source, r.status, r.customer_name ?? r.profiles?.name ?? '-', String(r.total_amount), r.payment_method ?? ''])
    const csv = [header, ...lines].map((l) => l.map((v) => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = `laporan-penjualan-${from}-${to}.csv`; a.click(); URL.revokeObjectURL(url)
  }

  return (
    <div>
      <AdminPageHeader title="Laporan Penjualan" description="Rekap penjualan gabungan online + kasir per periode." action={<div className="flex gap-2"><Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" /> Ekspor CSV</Button><Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Cetak</Button></div>} />

      <AdminCard className="p-4">
        <div className="grid gap-3 sm:grid-cols-5">
          <Field label="Periode"><Select value={period} onChange={(e) => setPeriod(e.target.value as Period)}><option value="daily">Harian</option><option value="weekly">Mingguan</option><option value="monthly">Bulanan</option><option value="custom">Rentang Tanggal</option></Select></Field>
          <Field label="Dari"><Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPeriod('custom') }} /></Field>
          <Field label="Sampai"><Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPeriod('custom') }} /></Field>
          <Field label="Sumber"><Select value={source} onChange={(e) => setSource(e.target.value as SourceFilter)}><option value="all">Online + Kasir</option><option value="online">Online</option><option value="kasir">Kasir</option></Select></Field>
          <div className="flex items-end"><Button className="w-full" onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Terapkan</Button></div>
        </div>
      </AdminCard>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-navy-100 bg-white p-4"><p className="text-xs font-semibold text-neutral-500">Total Penjualan</p><p className="mt-1 text-2xl font-extrabold text-black">{formatRupiah(totalSales)}</p><p className="mt-1 text-[11px] text-neutral-400">{formatDate(from)} - {formatDate(to)}</p></div>
        <div className="rounded-2xl border border-navy-100 bg-white p-4"><p className="text-xs font-semibold text-neutral-500">Jumlah Transaksi</p><p className="mt-1 text-2xl font-extrabold text-black">{txCount}</p></div>
        <div className="rounded-2xl border border-navy-100 bg-white p-4"><p className="text-xs font-semibold text-neutral-500">Omzet Kasir</p><p className="mt-1 text-2xl font-extrabold text-black">{formatRupiah(bySource.kasir)}</p></div>
        <div className="rounded-2xl border border-navy-100 bg-white p-4"><p className="text-xs font-semibold text-neutral-500">Omzet Online</p><p className="mt-1 text-2xl font-extrabold text-black">{formatRupiah(bySource.online)}</p></div>
      </div>

      <AdminCard className="mt-4">
        {loading && <Spinner label="Memuat laporan..." />}
        {error && <StateMessage icon={<RefreshCw className="h-10 w-10" />} title={error} />}
        {!loading && !error && (
          <TableShell>
            <thead><tr><Th>Invoice</Th><Th>Tanggal</Th><Th>Sumber</Th><Th>Status</Th><Th>Pelanggan/Kasir</Th><Th className="text-right">Total</Th></tr></thead>
            <tbody>
              {counted.map((r) => (
                <tr key={r.id}>
                  <Td className="font-mono text-xs font-semibold">{r.invoice_number}</Td>
                  <Td className="text-xs text-neutral-600">{formatDate(r.created_at)}</Td>
                  <Td>{r.source}</Td>
                  <Td>{r.status}</Td>
                  <Td>{r.customer_name || r.profiles?.name || '-'}</Td>
                  <Td className="text-right font-bold text-black">{formatRupiah(r.total_amount)}</Td>
                </tr>
              ))}
              {counted.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-neutral-500">Tidak ada transaksi pada periode ini.</td></tr>}
            </tbody>
          </TableShell>
        )}
      </AdminCard>
      <AdminCard className="mt-4 p-4">
        <h2 className="font-display text-base font-bold text-black">Produk Terlaris</h2>
        <p className="mt-1 text-xs text-neutral-500">Berdasarkan transaksi kasir + pesanan online diproses/selesai.</p>
        <div className="mt-3">
          <TableShell>
            <thead><tr><Th>Produk</Th><Th>Qty Terjual</Th><Th className="text-right">Omzet</Th></tr></thead>
            <tbody>
              {topProducts.map((p) => (
                <tr key={p.product_id}><Td className="font-semibold text-black">{p.name}</Td><Td>{p.qty}</Td><Td className="text-right font-bold text-black">{formatRupiah(p.omzet)}</Td></tr>
              ))}
              {topProducts.length === 0 && <tr><td colSpan={3} className="px-4 py-6 text-center text-sm text-neutral-500">Belum ada data produk terlaris.</td></tr>}
            </tbody>
          </TableShell>
        </div>
      </AdminCard>
      <p className="mt-3 text-xs text-neutral-500">Catatan: laporan menghitung transaksi kasir dan pesanan online berstatus diproses/selesai. Total cocok dengan data tabel <code>transactions</code>.</p>
    </div>
  )
}
export default AdminReportsPage
