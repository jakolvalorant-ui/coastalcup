import { useState } from 'react';
import { Search, Printer, Mail, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { orders, receipts } from '../../services/api';
import { useRealtime } from '../../hooks/useRealtime';
import { formatCurrency, formatDate } from '../../utils/format';
import Modal from '../../components/ui/Modal';
import ReceiptPreviewModal from '../../components/receipt/ReceiptPreviewModal';

export default function OrderHistory() {
  const [list, setList] = useState([]);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState(null);
  const [email, setEmail] = useState('');
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);

  const load = async () => {
    const params = {};
    if (search) params.search = search;
    if (from) params.from = from;
    if (to) params.to = to;
    const { data } = await orders.list(params);
    setList(data || []);
  };
  useRealtime(load, [search, from, to]);

  const printReceipt = async (order) => {
    if (order.status !== 'completed') {
      toast.error('Receipt only available for completed orders');
      return;
    }
    try {
      const { data } = await receipts.getByOrder(order.id);
      setReceiptPreview(data);
      setReceiptModalOpen(true);
    } catch (e) {
      toast.error(e.response?.data?.error || 'Receipt unavailable');
    }
  };

  const emailReceipt = async () => {
    if (!selected || !email) return;
    const r = await orders.emailReceipt(selected.id, email);
    toast.success(r.data.sent ? 'Email sent!' : r.data.reason || 'Configure SMTP to send emails');
    setSelected(null);
  };

  const refund = async (id) => {
    if (!confirm('Refund this order?')) return;
    await orders.refund(id);
    toast.success('Refunded');
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Order History</h1>
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-coastal-muted" size={18} />
          <input className="input-field pl-10" placeholder="Search order #..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <input type="date" className="input-field w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" className="input-field w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-coastal-muted text-left">
              <th className="p-4">Order #</th>
              <th className="p-4">Cashier</th>
              <th className="p-4">Total</th>
              <th className="p-4">Payment</th>
              <th className="p-4">Status</th>
              <th className="p-4">Date</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((o) => (
              <tr key={o.id} className="border-b border-white/5 hover:bg-white/5">
                <td className="p-4 font-mono">{o.order_number}</td>
                <td className="p-4">{o.cashier_name}</td>
                <td className="p-4 text-coastal-orange font-semibold">{formatCurrency(o.total)}</td>
                <td className="p-4 capitalize">{o.payment_method}</td>
                <td className="p-4">
                  <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${
                    o.status === 'completed' ? 'bg-green-500/20 text-green-400' :
                    o.status === 'refunded' ? 'bg-red-500/20 text-red-400' : 'bg-yellow-500/20 text-yellow-400'
                  }`}>{o.status}</span>
                </td>
                <td className="p-4 text-coastal-muted text-xs">{formatDate(o.created_at)}</td>
                <td className="p-4">
                  <div className="flex gap-1">
                    <button onClick={() => printReceipt(o)} className="p-2 hover:bg-white/10 rounded-lg" title="Print"><Printer size={16} /></button>
                    <button onClick={() => { setSelected(o); setEmail(''); }} className="p-2 hover:bg-white/10 rounded-lg" title="Email"><Mail size={16} /></button>
                    {o.status === 'completed' && (
                      <button onClick={() => refund(o.id)} className="p-2 text-red-400 hover:bg-red-400/10 rounded-lg" title="Refund"><RotateCcw size={16} /></button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && <p className="p-8 text-center text-coastal-muted">No orders found</p>}
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title="Email Receipt">
        <input className="input-field" type="email" placeholder="customer@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button onClick={emailReceipt} className="btn-primary w-full mt-4">Send Receipt</button>
      </Modal>

      <ReceiptPreviewModal
        open={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        receipt={receiptPreview}
        allowReprint
      />
    </div>
  );
}
