import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowRight,
  Banknote,
  Bike,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Info,
  Landmark,
  MapPin,
  PackageCheck,
  QrCode,
  Truck,
  Upload,
  UserRound,
} from 'lucide-react'
import { formatDateTime, formatRupiah } from '../../utils/format'
import { PAYMENT_PROOF_ALLOWED_TYPES, PAYMENT_PROOF_MAX_BYTES, STORE_SETTINGS } from '../../utils/constants'
import { useOrderStore } from '../../stores/orderStore'
import { Button } from '../../components/ui/Button'
import { Snowfall } from '../../components/shared/Snowflakes'
import Reveal from '../../components/shared/Reveal'
import { confirmWebOrderPayment, getWebOrderByNumber, type PublicOrder } from '../../services/webOrders'
import { uploadPaymentProof } from '../../services/storage'
import { cn } from '../../lib/utils'
import type { DeliveryOption, OrderStatus, PaymentMethod } from '../../types'

const deliveryLabels: Record<DeliveryOption, string> = {
  pickup: 'Ambil di Toko',
  gojek: 'Dikirim Gojek / GoSend',
  shopee: 'Dikirim ShopeeFood',
  courier: 'Kurir Lain / Ekspedisi',
}

const paymentLabels: Record<PaymentMethod, string> = {
  qris: 'QR Code (QRIS)',
  transfer: 'Transfer Bank',
  cash: 'Tunai / COD',
}

const statusMeta: Record<OrderStatus, { label: string; className: string }> = {
  menunggu_pembayaran: { label: 'Menunggu Pembayaran', className: 'bg-amber-100 text-amber-800' },
  menunggu_verifikasi: { label: 'Menunggu Verifikasi', className: 'bg-orange-100 text-orange-800' },
  diproses: { label: 'Diproses', className: 'bg-sky-100 text-sky-800' },
  selesai: { label: 'Selesai', className: 'bg-emerald-100 text-emerald-800' },
  dibatalkan: { label: 'Dibatalkan', className: 'bg-red-100 text-red-800' },
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const localOrder = useOrderStore((s) => s.getOrder(id ?? '') ?? s.getOrderByNumber(id ?? ''))
  const markPaymentUploaded = useOrderStore((s) => s.markPaymentUploaded)
  const setLocalStatus = useOrderStore((s) => s.setStatus)

  const [remoteOrder, setRemoteOrder] = useState<PublicOrder | null>(null)
  const [loading, setLoading] = useState(true)
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)

  const orderNumber = localOrder?.number ?? id ?? ''

  useEffect(() => {
    let active = true
    if (!orderNumber) {
      setLoading(false)
      return
    }
    void (async () => {
      setLoading(true)
      const res = await getWebOrderByNumber(orderNumber)
      if (!active) return
      if (res.data) {
        setRemoteOrder(res.data)
        if (localOrder) setLocalStatus(localOrder.id, res.data.status)
      }
      setLoading(false)
    })()
    return () => { active = false }
  }, [orderNumber]) // eslint-disable-line react-hooks/exhaustive-deps

  const status = (remoteOrder?.status ?? localOrder?.status ?? 'menunggu_pembayaran') as OrderStatus
  const payment = ((remoteOrder?.payment_method ?? localOrder?.payment ?? 'transfer') as PaymentMethod)
  const total = remoteOrder?.total_amount ?? localOrder?.total ?? 0
  const items = remoteOrder?.items ?? localOrder?.items ?? []
  const displayName = remoteOrder?.customer_name ?? localOrder?.customer_name ?? '-'
  const phone = remoteOrder?.customer_phone ?? localOrder?.customer_phone ?? '-'
  const address = remoteOrder?.address ?? localOrder?.address ?? ''
  const titikLokasi = remoteOrder?.titik_lokasi ?? localOrder?.titik_lokasi ?? ''
  const notes = remoteOrder?.notes ?? localOrder?.notes ?? ''
  const delivery = ((remoteOrder?.delivery ?? localOrder?.delivery ?? 'pickup') as DeliveryOption)
  const proofUrl = remoteOrder?.payment_proof_url ?? localOrder?.payment_proof_url ?? null

  const canUploadProof = status === 'menunggu_pembayaran' || status === 'menunggu_verifikasi'

  const handleConfirmPayment = async () => {
    if (!proofFile) { setConfirmError('Pilih file bukti pembayaran terlebih dahulu.'); return }
    if (!PAYMENT_PROOF_ALLOWED_TYPES.includes(proofFile.type as typeof PAYMENT_PROOF_ALLOWED_TYPES[number])) {
      setConfirmError('Format bukti harus JPG, PNG, atau WebP.'); return
    }
    if (proofFile.size > PAYMENT_PROOF_MAX_BYTES) {
      setConfirmError('Ukuran bukti pembayaran maksimal 2 MB.'); return
    }
    setConfirming(true)
    setConfirmError(null)
    const up = await uploadPaymentProof(proofFile, orderNumber)
    if (up.error || !up.url) {
      setConfirming(false)
      setConfirmError(up.error ?? 'Gagal mengunggah bukti pembayaran.')
      return
    }
    const res = await confirmWebOrderPayment(orderNumber, up.url)
    setConfirming(false)
    if (res.error) { setConfirmError(res.error); return }
    setRemoteOrder((prev) => prev ? { ...prev, status: 'menunggu_verifikasi', payment_proof_url: up.url, payment_confirmed_at: new Date().toISOString() } : prev)
    if (localOrder) markPaymentUploaded(localOrder.id, up.url)
    setProofFile(null)
  }

  if (!localOrder && !remoteOrder && !loading) {
    return (
      <div className="bg-white">
        <section className="relative overflow-hidden bg-navy-950 py-20 text-white">
          <div className="absolute inset-0 bg-gradient-to-br from-royal-950 via-navy-950 to-navy-900" />
          <Snowfall count={12} />
          <div className="container-site relative text-center"><h1 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">Pesanan</h1></div>
        </section>
        <div className="container-site flex flex-col items-center gap-3 py-16 text-center">
          <PackageCheck className="h-12 w-12 text-neutral-400" />
          <p className="text-base font-semibold text-black">Pesanan tidak ditemukan.</p>
          <Link to="/produk"><Button size="lg">Lihat Produk <ArrowRight className="h-4 w-4" /></Button></Link>
        </div>
      </div>
    )
  }

  const st = statusMeta[status]

  return (
    <div className="bg-white">
      <section className="relative overflow-hidden bg-navy-950 py-16 text-white">
        <div className="absolute inset-0 bg-gradient-to-br from-royal-950 via-navy-950 to-navy-900" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(0,209,249,0.18),transparent_55%)]" />
        <Snowfall count={12} />
        <div className="container-site relative text-center">
          <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl shadow-emerald-500/30">
            <CheckCircle2 className="h-10 w-10" />
          </span>
          <h1 className="mt-5 font-display text-3xl font-extrabold sm:text-4xl">Pesanan Berhasil Dibuat!</h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-navy-200">
            Terima kasih, {displayName}. Simpan nomor pesanan Anda dan lakukan pembayaran sesuai instruksi.
          </p>
        </div>
      </section>

      <div className="container-site py-12">
        <div className="grid items-start gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Reveal>
              <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-navy-400">No. Pesanan</p>
                    <p className="font-display text-lg font-extrabold text-navy-900">{orderNumber}</p>
                  </div>
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold', st.className)}>
                    {status === 'selesai' ? <Check className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                    {st.label}
                  </span>
                </div>
                <p className="mt-4 flex items-center gap-1.5 text-sm text-navy-500">
                  <ClipboardList className="h-4 w-4 text-ice-500" />
                  Dibuat {formatDateTime(remoteOrder?.created_at ?? localOrder?.created_at ?? new Date().toISOString())}
                </p>
              </div>
            </Reveal>

            <Reveal delay={60}>
              <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-navy-900">
                  <Info className="h-5 w-5 text-ice-500" /> Detail Pesanan
                </h3>
                <div className="mt-4 divide-y divide-navy-100">
                  {items.map((item) => (
                    <div key={`${item.product_id}-${item.name}`} className="flex items-center justify-between gap-3 py-3">
                      <span className="text-sm font-semibold text-navy-800">{item.name} <span className="font-medium text-navy-400">×{item.quantity}</span></span>
                      <span className="text-sm font-bold text-navy-900">{formatRupiah(item.subtotal)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-dashed border-navy-200 pt-4">
                  <span className="font-display text-base font-bold text-navy-900">Total</span>
                  <span className="font-display text-xl font-extrabold text-royal-600">{formatRupiah(total)}</span>
                </div>
              </div>
            </Reveal>

            <Reveal delay={120}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm">
                  <h3 className="flex items-center gap-2 font-display text-base font-bold text-navy-900"><UserRound className="h-5 w-5 text-ice-500" /> Data Pemesan</h3>
                  <dl className="mt-4 space-y-2.5 text-sm">
                    <div><dt className="text-xs font-semibold uppercase tracking-wider text-navy-400">Nama</dt><dd className="font-semibold text-navy-800">{displayName}</dd></div>
                    <div><dt className="text-xs font-semibold uppercase tracking-wider text-navy-400">WhatsApp</dt><dd className="font-semibold text-navy-800">{phone}</dd></div>
                    {address && <div><dt className="text-xs font-semibold uppercase tracking-wider text-navy-400">Alamat</dt><dd className="flex items-start gap-1.5 text-navy-600"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ice-500" /><span className="break-words">{address}</span></dd></div>}
                    {titikLokasi && <div><dt className="text-xs font-semibold uppercase tracking-wider text-navy-400">Titik Lokasi</dt><dd><a href={titikLokasi} target="_blank" rel="noreferrer" className="break-all text-royal-600 underline">{titikLokasi}</a></dd></div>}
                    {notes && <div><dt className="text-xs font-semibold uppercase tracking-wider text-navy-400">Catatan</dt><dd className="whitespace-pre-line text-navy-600">{notes}</dd></div>}
                  </dl>
                </div>
                <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm">
                  <h3 className="flex items-center gap-2 font-display text-base font-bold text-navy-900"><Truck className="h-5 w-5 text-ice-500" /> Pengiriman & Pembayaran</h3>
                  <dl className="mt-4 space-y-2.5 text-sm">
                    <div><dt className="text-xs font-semibold uppercase tracking-wider text-navy-400">Pengiriman</dt><dd className="font-semibold text-navy-800">{deliveryLabels[delivery] ?? delivery}</dd></div>
                    <div><dt className="text-xs font-semibold uppercase tracking-wider text-navy-400">Pembayaran</dt><dd className="font-semibold text-navy-800">{paymentLabels[payment] ?? payment}</dd></div>
                  </dl>
                  {delivery === 'gojek' && STORE_SETTINGS.gojek_url && <a href={STORE_SETTINGS.gojek_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#00AA13] px-5 py-2.5 text-sm font-bold text-white"><Bike className="h-4 w-4" /> Pesan via GoFood</a>}
                  {delivery === 'shopee' && STORE_SETTINGS.shopee_url && <a href={STORE_SETTINGS.shopee_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#EE4D2D] px-5 py-2.5 text-sm font-bold text-white"><Truck className="h-4 w-4" /> Pesan via ShopeeFood</a>}
                </div>
              </div>
            </Reveal>

            <Reveal delay={180}>
              <PaymentInstructions payment={payment} total={total} />
            </Reveal>

            <Reveal delay={220}>
              <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-navy-900"><Upload className="h-5 w-5 text-ice-500" /> Unggah Bukti Pembayaran</h3>
                <p className="mt-2 text-sm text-navy-600">Unggah foto/screenshot bukti transfer atau pembayaran. Format JPG/PNG/WebP, maksimal 2 MB.</p>
                {proofUrl && (
                  <a href={proofUrl} target="_blank" rel="noreferrer" className="mt-4 block overflow-hidden rounded-2xl border border-navy-100 bg-navy-50">
                    <img src={proofUrl} alt="Bukti pembayaran" className="max-h-72 w-full object-contain" />
                  </a>
                )}
                {canUploadProof ? (
                  <div className="mt-4 space-y-3">
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setProofFile(e.target.files?.[0] ?? null)} className="block w-full rounded-xl border border-navy-200 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-navy-100 file:px-3 file:py-2 file:text-sm file:font-semibold" />
                    {confirmError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{confirmError}</p>}
                    <Button onClick={handleConfirmPayment} loading={confirming} disabled={confirming || !proofFile}>
                      <Upload className="h-4 w-4" /> {proofUrl ? 'Kirim Ulang Bukti Pembayaran' : 'Kirim Bukti Pembayaran'}
                    </Button>
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl bg-navy-50 px-4 py-3 text-sm text-navy-600">Status pesanan saat ini: <span className="font-semibold">{st.label}</span>.</p>
                )}
              </div>
            </Reveal>
          </div>

          <Reveal delay={80}>
            <div className="rounded-3xl bg-gradient-to-br from-navy-800 to-royal-950 p-6 text-white shadow-xl lg:sticky lg:top-24">
              <h3 className="flex items-center gap-2 font-display text-lg font-bold"><CheckCircle2 className="h-5 w-5 text-emerald-400" />Langkah Berikutnya</h3>
              <ol className="mt-4 space-y-4 text-sm text-navy-200">
                <Step n={1}>Lakukan pembayaran sesuai instruksi.</Step>
                <Step n={2}>Unggah bukti bayar di halaman ini.</Step>
                <Step n={3}>Admin memverifikasi bukti pembayaran.</Step>
                <Step n={4}>Pesanan diproses/dikirim setelah terverifikasi.</Step>
              </ol>
              <div className="mt-4 rounded-2xl bg-white/10 px-4 py-3 text-xs text-navy-200">
                Simpan nomor pesanan <span className="font-bold text-white">{orderNumber}</span> untuk cek status.
              </div>
              <div className="mt-5 space-y-2">
                <Link to="/produk" className="flex w-full items-center justify-center gap-2 rounded-full bg-ice-400 px-4 py-3 text-sm font-bold text-navy-950 transition-colors hover:bg-ice-300">Belanja Lagi <ArrowRight className="h-4 w-4" /></Link>
                <Link to="/" className="flex w-full items-center justify-center gap-2 rounded-full border border-white/25 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10">Kembali ke Beranda</Link>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </div>
  )
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ice-400 text-xs font-bold text-navy-950">{n}</span>
      <span>{children}</span>
    </li>
  )
}

function PaymentInstructions({ payment, total }: { payment: PaymentMethod; total: number }) {
  if (payment === 'qris') {
    return (
      <div className="rounded-3xl border border-royal-100 bg-gradient-to-br from-white to-royal-50/40 p-6 shadow-sm">
        <h3 className="flex items-center gap-2 font-display text-lg font-bold text-navy-900"><QrCode className="h-5 w-5 text-ice-500" /> Pembayaran QRIS</h3>
        <p className="mt-2 text-sm text-navy-600">Scan kode QR di bawah lewat aplikasi m-Banking / e-wallet apa pun.</p>
        <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <div className="flex h-44 w-44 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-navy-200 bg-white p-2">
            {STORE_SETTINGS.qris_image_url ? <img src={STORE_SETTINGS.qris_image_url} alt="QRIS" className="h-full w-full object-contain" /> : <div className="text-center"><QrCode className="mx-auto h-16 w-16 text-navy-200" /><p className="mt-2 text-[10px] font-semibold text-navy-400">QRIS belum diatur</p></div>}
          </div>
          <div className="space-y-3 text-sm text-navy-700">
            <Row label="Merchant" value={STORE_SETTINGS.name} />
            <Row label="Nominal" value={formatRupiah(total)} highlight />
            <p className="text-xs text-navy-500">Setelah bayar, unggah bukti pada form di bawah.</p>
          </div>
        </div>
      </div>
    )
  }
  if (payment === 'transfer') {
    return (
      <div className="rounded-3xl border border-royal-100 bg-gradient-to-br from-white to-royal-50/40 p-6 shadow-sm">
        <h3 className="flex items-center gap-2 font-display text-lg font-bold text-navy-900"><Landmark className="h-5 w-5 text-ice-500" /> Transfer Bank</h3>
        <p className="mt-2 text-sm text-navy-600">Transfer sesuai nominal, lalu unggah bukti pembayaran.</p>
        <div className="mt-5 rounded-2xl border border-navy-100 bg-white p-4">
          <dl className="space-y-3 text-sm">
            <Row label="Bank" value={STORE_SETTINGS.bank_name ?? '-'} />
            <Row label="No. Rekening" value={STORE_SETTINGS.bank_account ?? '-'} mono />
            <Row label="Atas Nama" value={STORE_SETTINGS.bank_holder ?? STORE_SETTINGS.name} />
            <Row label="Nominal" value={formatRupiah(total)} highlight />
          </dl>
        </div>
      </div>
    )
  }
  return (
    <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm">
      <h3 className="flex items-center gap-2 font-display text-lg font-bold text-navy-900"><Banknote className="h-5 w-5 text-ice-500" /> Tunai / COD</h3>
      <p className="mt-3 text-sm leading-relaxed text-navy-600">Siapkan uang tunai pas saat pengambilan/pengiriman. Nominal: <span className="font-bold text-navy-900">{formatRupiah(total)}</span>.</p>
      <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"><CreditCard className="h-4 w-4" /> Pembayaran dilakukan saat barang diterima.</div>
    </div>
  )
}

function Row({ label, value, mono, highlight }: { label: string; value: string; mono?: boolean; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-navy-500">{label}</dt>
      <dd className={cn('font-semibold', mono && 'font-mono tracking-wide', highlight ? 'text-lg font-extrabold text-royal-600' : 'text-navy-900')}>{value}</dd>
    </div>
  )
}

export default OrderDetailPage
