export type Role = 'admin' | 'cashier'

export interface Profile {
  id: string
  user_id: string
  name: string
  email: string
  role: Role
  created_at: string
}

export interface Category {
  id: string
  name: string
  description: string | null
  image_url: string | null
  created_at: string
  updated_at: string
  products?: Array<{ count: number }> | null
}

export interface Product {
  id: string
  barcode: string
  name: string
  description: string | null
  category_id: string | null
  price: number
  stock: number
  image_url: string | null
  is_best_seller: boolean
  created_at: string
  updated_at: string
  categories?: Pick<Category, 'id' | 'name' | 'image_url'> | null
}

export interface Batch {
  id: string
  product_id: string
  quantity: number
  expiry_date: string
  note: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  products?: Pick<Product, 'id' | 'name'> | null
}

export interface Testimonial {
  id: string
  name: string
  job: string | null
  message: string
  rating: number
  image_url: string | null
  is_active: boolean
  created_at: string
}

export type TransactionSource = 'online' | 'kasir'
export type OrderStatus =
  | 'menunggu_pembayaran'
  | 'menunggu_verifikasi'
  | 'diproses'
  | 'selesai'
  | 'dibatalkan'

export interface Transaction {
  id: string
  invoice_number: string
  cashier_id: string | null
  total_amount: number
  payment_amount: number
  change_amount: number
  source: TransactionSource
  status: OrderStatus
  customer_name: string | null
  customer_phone: string | null
  address: string | null
  titik_lokasi: string | null
  notes: string | null
  delivery: DeliveryOption | string | null
  payment_method: PaymentMethod | string | null
  payment_proof_url: string | null
  payment_confirmed_at: string | null
  verified_by: string | null
  verified_at: string | null
  created_at: string
  profiles?: Pick<Profile, 'id' | 'name'> | null
}

export interface TransactionItem {
  id: string
  transaction_id: string
  product_id: string
  quantity: number
  price: number
  subtotal: number
  products?: Pick<Product, 'id' | 'name' | 'barcode'> | null
}

export interface CartItem {
  product: Pick<
    Product,
    | 'id'
    | 'barcode'
    | 'name'
    | 'price'
    | 'stock'
    | 'image_url'
    | 'description'
  >
  quantity: number
}

export interface StoreSettings {
  name: string
  tagline: string
  address: string
  phone: string
  whatsapp: string
  owner_instagram: string
  instagram: string
  open_hours: string
  maps_url: string
  map_embed: string
  bank_name?: string
  bank_account?: string
  bank_holder?: string
  qris_image_url?: string | null
  shopee_url?: string | null
  gojek_url?: string | null
}

export interface OrderItem {
  product_id: string
  name: string
  quantity: number
  price: number
  subtotal: number
}

export type DeliveryOption = 'pickup' | 'gojek' | 'shopee' | 'courier'
export type PaymentMethod = 'qris' | 'transfer' | 'cash'

/** Local draft kept only for UX continuity; source of truth is transactions table. */
export interface Order {
  id: string
  number: string
  created_at: string
  items: OrderItem[]
  total: number
  customer_name: string
  customer_phone: string
  address: string
  titik_lokasi?: string
  notes: string
  delivery: DeliveryOption
  payment: PaymentMethod
  status: OrderStatus
  payment_proof_url?: string | null
}

export interface StockLog {
  id: string
  product_id: string
  batch_id: string | null
  change_type: 'sale' | 'sale_cancel_restore' | 'stock_opname' | 'batch_in' | 'batch_adjustment' | 'manual'
  stock_before: number
  stock_after: number
  delta: number
  reason: string | null
  source: string | null
  reference_id: string | null
  created_by: string | null
  created_at: string
  products?: Pick<Product, 'id' | 'name'> | null
  profiles?: Pick<Profile, 'id' | 'name'> | null
}

export type NotificationKind = 'low_stock' | 'out_of_stock' | 'expiry_soon' | 'expired'

export interface AppNotification {
  id: string
  kind: NotificationKind
  title: string
  message: string
  created_at: string
  read: boolean
  product_id?: string
  batch_id?: string
  href?: string
  dedupe_key: string
}

export interface WebStat {
  id: string
  path: string
  created_at: string
}

export interface WebStats {
  today: number
  total: number
  topPaths: Array<{ path: string; count: number }>
  recent: WebStat[]
}

export interface LiveActivity {
  type: 'transaction' | 'pageview' | 'weborder'
  id: string
  title: string
  detail: string
  created_at: string
  payload?: unknown
}
