import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { DollarSign, ShoppingBag, Package, TrendingUp, AlertTriangle } from 'lucide-react';
import { analytics } from '../../services/api';
import { useRealtime } from '../../hooks/useRealtime';
import { formatCurrency, formatDate } from '../../utils/format';
import { CardSkeleton } from '../../components/ui/Skeleton';

const StatCard = ({ icon: Icon, label, value, sub, color }) => (
  <motion.div whileHover={{ y: -2 }} className="glass-card p-5">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-coastal-muted text-sm">{label}</p>
        <p className="text-2xl font-bold mt-1 text-coastal-cream">{value}</p>
        {sub && <p className="text-xs text-coastal-muted mt-1">{sub}</p>}
      </div>
      <div className={`p-3 rounded-xl ${color}`}>
        <Icon size={22} />
      </div>
    </div>
  </motion.div>
);

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data: d } = await analytics.dashboard();
      setData(d);
    } finally {
      setLoading(false);
    }
  };

  useRealtime(load, []);

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <CardSkeleton key={i} />)}
      </div>
    );
  }

  const d = data || {};
  const hasSales = (d.orders || 0) > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Dashboard</h1>
        <p className="text-coastal-muted text-sm">Real-time business overview</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={DollarSign} label="Total Revenue" value={formatCurrency(d.revenue)} sub={`Today: ${formatCurrency(d.todayRevenue)}`} color="bg-green-500/20 text-green-400" />
        <StatCard icon={ShoppingBag} label="Total Orders" value={d.orders ?? 0} sub={`Today: ${d.todayOrders ?? 0}`} color="bg-coastal-orange/20 text-coastal-orange" />
        <StatCard icon={TrendingUp} label="Best Seller" value={d.bestSeller || 'None'} color="bg-purple-500/20 text-purple-400" />
        <StatCard icon={AlertTriangle} label="Inventory Alerts" value={d.inventoryAlerts ?? 0} color="bg-red-500/20 text-red-400" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-5">
          <h3 className="font-semibold mb-4">Daily Sales</h3>
          {hasSales && d.dailySales?.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={d.dailySales}>
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e67e22" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#e67e22" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#3d2b1f" />
                <XAxis dataKey="date" tick={{ fill: '#8b7355', fontSize: 11 }} />
                <YAxis tick={{ fill: '#8b7355', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#1a1410', border: '1px solid #3d2b1f' }} />
                <Area type="monotone" dataKey="revenue" stroke="#e67e22" fill="url(#salesGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-coastal-muted">
              <p>No sales data yet — charts populate after transactions</p>
            </div>
          )}
        </div>

        <div className="glass-card p-5">
          <h3 className="font-semibold mb-4">Monthly Revenue</h3>
          {hasSales && d.monthlyRevenue?.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={d.monthlyRevenue}>
                <CartesianGrid strokeDasharray="3 3" stroke="#3d2b1f" />
                <XAxis dataKey="date" tick={{ fill: '#8b7355', fontSize: 11 }} />
                <YAxis tick={{ fill: '#8b7355', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#1a1410', border: '1px solid #3d2b1f' }} />
                <Bar dataKey="revenue" fill="#e67e22" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-coastal-muted">₱0.00 — awaiting first sale</div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-5">
          <h3 className="font-semibold mb-4">Recent Orders</h3>
          {d.recentOrders?.length > 0 ? (
            <div className="space-y-2">
              {d.recentOrders.map((o) => (
                <div key={o.id} className="flex justify-between items-center py-2 border-b border-white/5">
                  <div>
                    <p className="font-medium text-sm">{o.order_number}</p>
                    <p className="text-xs text-coastal-muted">{o.cashier_name} · {formatDate(o.created_at)}</p>
                  </div>
                  <span className="text-coastal-orange font-semibold">{formatCurrency(o.total)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-coastal-muted text-sm">No orders yet</p>
          )}
        </div>

        <div className="glass-card p-5">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <Package size={18} /> Inventory Status
          </h3>
          {d.inventoryStatus?.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {d.inventoryStatus.slice(0, 8).map((i) => (
                <div key={i.id} className="flex justify-between items-center py-2 border-b border-white/5">
                  <span className="text-sm">{i.name}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    i.status === 'in_stock' ? 'bg-green-500/20 text-green-400' :
                    i.status === 'low_stock' ? 'bg-yellow-500/20 text-yellow-400' :
                    'bg-red-500/20 text-red-400'
                  }`}>
                    {i.quantity} {i.unit || 'pcs'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-coastal-muted text-sm">No inventory items — add items in Inventory</p>
          )}
        </div>
      </div>
    </div>
  );
}
