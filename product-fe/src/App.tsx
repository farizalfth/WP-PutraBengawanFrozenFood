import { useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { useAuthStore } from './stores/authStore'
import PublicLayout from './layouts/PublicLayout'
import AdminLayout from './layouts/AdminLayout'
import CashierLayout from './layouts/CashierLayout'
import { AdminRoute, CashierRoute } from './components/auth/ProtectedRoutes'
import Toaster from './components/shared/Toaster'

import HomePage from './pages/public/HomePage'
import ProdukPage from './pages/public/ProdukPage'
import ProdukDetailPage from './pages/public/ProdukDetailPage'
import TentangKamiPage from './pages/public/TentangKamiPage'
import CaraOrderPage from './pages/public/CaraOrderPage'
import TestimoniPage from './pages/public/TestimoniPage'
import KontakPage from './pages/public/KontakPage'
import CartPage from './pages/public/CartPage'
import CheckoutPage from './pages/public/CheckoutPage'
import { OrderDetailPage } from './pages/public/OrderDetailPage'

import AdminLoginPage from './pages/admin/AdminLoginPage'
import ResetPasswordPage from './pages/admin/ResetPasswordPage'
import AdminDashboardPage from './pages/admin/AdminDashboardPage'
import AdminProductsPage from './pages/admin/AdminProductsPage'
import AdminCategoriesPage from './pages/admin/AdminCategoriesPage'
import AdminTransactionsPage from './pages/admin/AdminTransactionsPage'
import AdminWebOrdersPage from './pages/admin/AdminWebOrdersPage'
import AdminTestimonialsPage from './pages/admin/AdminTestimonialsPage'
import AdminUsersPage from './pages/admin/AdminUsersPage'
import AdminAccountPage from './pages/admin/AdminAccountPage'
import AdminBatchesPage from './pages/admin/AdminBatchesPage'
import AdminStockOpnamePage from './pages/admin/AdminStockOpnamePage'
import AdminReportsPage from './pages/admin/AdminReportsPage'
import AdminNotificationsPage from './pages/admin/AdminNotificationsPage'

import CashierPage from './pages/cashier/CashierPage'
import NotFoundPage from './pages/public/NotFoundPage'

function AppBootstrap() {
  const init = useAuthStore((s) => s.init)
  useEffect(() => {
    init()
  }, [init])
  return null
}

function App() {
  return (
    <BrowserRouter>
      <AppBootstrap />
      <Toaster />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/tentang-kami" element={<TentangKamiPage />} />
          <Route path="/produk" element={<ProdukPage />} />
          <Route path="/produk/:id" element={<ProdukDetailPage />} />
          <Route path="/cara-order" element={<CaraOrderPage />} />
          <Route path="/testimoni" element={<TestimoniPage />} />
          <Route path="/kontak" element={<KontakPage />} />
          <Route path="/keranjang" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/pesanan/:id" element={<OrderDetailPage />} />
        </Route>

        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin/reset-password" element={<ResetPasswordPage />} />

        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="produk" element={<AdminProductsPage />} />
            <Route path="batch" element={<AdminBatchesPage />} />
            <Route path="stok-opname" element={<AdminStockOpnamePage />} />
            <Route path="kategori" element={<AdminCategoriesPage />} />
            <Route path="transaksi" element={<AdminTransactionsPage />} />
            <Route path="pesanan-online" element={<AdminWebOrdersPage />} />
            <Route path="laporan" element={<AdminReportsPage />} />
            <Route path="notifikasi" element={<AdminNotificationsPage />} />
            <Route path="testimoni" element={<AdminTestimonialsPage />} />
            <Route path="pengguna" element={<AdminUsersPage />} />
            <Route path="akun" element={<AdminAccountPage />} />
          </Route>
        </Route>

        <Route element={<CashierRoute />}>
          <Route path="/kasir" element={<CashierLayout />}>
            <Route index element={<CashierPage />} />
          </Route>
        </Route>

        <Route element={<PublicLayout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App