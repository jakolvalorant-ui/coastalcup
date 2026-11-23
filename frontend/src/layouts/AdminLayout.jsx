import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard, UtensilsCrossed, Package, Users, BarChart3,
  Gift, History, Shield, Database, Settings, LogOut, Coffee, Monitor, Receipt,
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import NotificationCenter from '../components/NotificationCenter';
import ThemeToggle from '../components/ThemeToggle';
import { useOfflineStore } from '../store/useOfflineStore';

const nav = [
  { to: '/admin', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/admin/menu', icon: UtensilsCrossed, label: 'Menu' },
  { to: '/admin/inventory', icon: Package, label: 'Inventory' },
  { to: '/admin/users', icon: Users, label: 'Users' },
  { to: '/admin/reports', icon: BarChart3, label: 'Reports' },
  { to: '/admin/loyalty', icon: Gift, label: 'Loyalty' },
  { to: '/admin/orders', icon: History, label: 'Orders' },
  { to: '/admin/receipts', icon: Receipt, label: 'Receipts' },
  { to: '/admin/audit', icon: Shield, label: 'Audit Logs' },
  { to: '/admin/backup', icon: Database, label: 'Backup' },
  { to: '/admin/settings', icon: Settings, label: 'Settings' },
];

export default function AdminLayout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const isOnline = useOfflineStore((s) => s.isOnline);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-coastal-black flex">
      <aside className="w-64 bg-coastal-dark border-r border-coastal-brown/30 flex flex-col fixed h-full z-30 no-print">
        <div className="p-6 border-b border-coastal-brown/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-coastal-orange/20 flex items-center justify-center">
              <Coffee className="text-coastal-orange" size={22} />
            </div>
            <div>
              <h1 className="font-display font-bold text-coastal-cream">Coastal Cup</h1>
              <p className="text-xs text-coastal-muted">Admin Panel</p>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {nav.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                  isActive
                    ? 'bg-coastal-orange/20 text-coastal-orange border border-coastal-orange/30'
                    : 'text-coastal-sand hover:bg-white/5'
                }`
              }
            >
              <Icon size={18} />
              <span className="text-sm font-medium">{label}</span>
            </NavLink>
          ))}
          <NavLink
            to="/pos"
            className="flex items-center gap-3 px-4 py-3 rounded-xl text-coastal-sand hover:bg-white/5 mt-4 border border-dashed border-coastal-brown/40"
          >
            <Monitor size={18} />
            <span className="text-sm font-medium">Open POS</span>
          </NavLink>
        </nav>
        <div className="p-4 border-t border-coastal-brown/30">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-coastal-brown flex items-center justify-center text-sm font-bold">
              {user?.username?.[0]?.toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user?.username}</p>
              <p className="text-xs text-coastal-muted capitalize">{user?.role}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-400 hover:bg-red-400/10 rounded-xl transition-colors">
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 ml-64">
        <header className="sticky top-0 z-20 bg-coastal-dark/80 backdrop-blur-glass border-b border-coastal-brown/30 px-6 py-4 flex items-center justify-between no-print">
          <div className="flex items-center gap-3">
            <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-red-500'}`} />
            <span className="text-sm text-coastal-muted">{isOnline ? 'Online' : 'Offline Mode'}</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <NotificationCenter />
          </div>
        </header>
        <main className="p-6">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
