import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './layouts/AdminLayout';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Dashboard from './pages/admin/Dashboard';
import MenuManagement from './pages/admin/MenuManagement';
import InventoryManagement from './pages/admin/InventoryManagement';
import UsersManagement from './pages/admin/UsersManagement';
import Reports from './pages/admin/Reports';
import Loyalty from './pages/admin/Loyalty';
import OrderHistory from './pages/admin/OrderHistory';
import ReceiptHistory from './pages/admin/ReceiptHistory';
import AuditLogs from './pages/admin/AuditLogs';
import Backup from './pages/admin/Backup';
import Settings from './pages/admin/Settings';
import POS from './pages/pos/POS';
import { useThemeStore } from './store/useThemeStore';
import { useAuthStore } from './store/useAuthStore';

function HomeRedirect() {
  const user = useAuthStore((s) => s.user);
  const token = localStorage.getItem('cc_token');
  if (!token || !user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'admin' ? '/admin' : '/pos'} replace />;
}

export default function App() {
  const initTheme = useThemeStore((s) => s.init);

  useEffect(() => {
    initTheme();
    const token = localStorage.getItem('cc_token');
    if (token) useAuthStore.getState().refreshUser();
  }, []);

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: { background: '#1a1410', color: '#f5e6d3', border: '1px solid #3d2b1f' },
        }}
      />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/" element={<HomeRedirect />} />

        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['admin']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="menu" element={<MenuManagement />} />
          <Route path="inventory" element={<InventoryManagement />} />
          <Route path="users" element={<UsersManagement />} />
          <Route path="reports" element={<Reports />} />
          <Route path="loyalty" element={<Loyalty />} />
          <Route path="orders" element={<OrderHistory />} />
          <Route path="receipts" element={<ReceiptHistory />} />
          <Route path="audit" element={<AuditLogs />} />
          <Route path="backup" element={<Backup />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        <Route
          path="/pos"
          element={
            <ProtectedRoute roles={['admin', 'cashier']}>
              <POS />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
