import { create, type StateCreator } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Order, OrderItem, DeliveryOption, PaymentMethod, OrderStatus } from '../types'

export interface CreateOrderInput {
  items: OrderItem[]
  total: number
  customer_name: string
  customer_phone: string
  address: string
  titik_lokasi?: string
  notes: string
  delivery: DeliveryOption
  payment: PaymentMethod
}

interface OrderState {
  orders: Order[]
  createOrder: (input: CreateOrderInput) => Order
  getOrder: (id: string) => Order | undefined
  getOrderByNumber: (number: string) => Order | undefined
  markPaymentUploaded: (id: string, proofUrl: string) => void
  setStatus: (id: string, status: OrderStatus) => void
}

function pad(n: number, len = 2): string {
  return String(n).padStart(len, '0')
}

export function generateOrderNumber(): string {
  const now = new Date()
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
  const timePart = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const rand = Math.floor(Math.random() * 90 + 10)
  return `PBFF-${datePart}-${timePart}-${rand}`
}

const orderStore: StateCreator<OrderState> = (set, get) => ({
  orders: [],

  createOrder: (input) => {
    const id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
    const order: Order = {
      id,
      number: generateOrderNumber(),
      created_at: new Date().toISOString(),
      items: input.items,
      total: input.total,
      customer_name: input.customer_name,
      customer_phone: input.customer_phone,
      address: input.address,
      titik_lokasi: input.titik_lokasi,
      notes: input.notes,
      delivery: input.delivery,
      payment: input.payment,
      status: 'menunggu_pembayaran',
      payment_proof_url: null,
    }
    set({ orders: [order, ...get().orders] })
    return order
  },

  getOrder: (id) => get().orders.find((o) => o.id === id),
  getOrderByNumber: (number) => get().orders.find((o) => o.number === number),
  markPaymentUploaded: (id, proofUrl) =>
    set({
      orders: get().orders.map((o) =>
        o.id === id ? { ...o, payment_proof_url: proofUrl, status: 'menunggu_verifikasi' } : o,
      ),
    }),
  setStatus: (id, status) =>
    set({ orders: get().orders.map((o) => (o.id === id ? { ...o, status } : o)) }),
})

export const useOrderStore = create<OrderState>()(
  persist(orderStore, {
    name: 'pbf-orders',
    version: 3,
  }),
)
