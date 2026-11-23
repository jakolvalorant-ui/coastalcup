import { useState } from 'react';
import { Search, Printer, Eye, History } from 'lucide-react';
import toast from 'react-hot-toast';
import { receipts } from '../../services/api';
import { useRealtime } from '../../hooks/useRealtime';
import { formatCurrency, formatDate } from '../../utils/format';
import ReceiptPreviewModal from '../../components/receipt/ReceiptPreviewModal';
import Modal from '../../components/ui/Modal';

export default function ReceiptHistory() {
  const [list, setList] = useState([]);
  const [receiptNumber, setReceiptNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [cashierName, setCashierName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [reprintHistory, setReprintHistory] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  const load = async () => {
    const params = {};
    if (receiptNumber) params.receipt_number = receiptNumber;
    if (transactionId) params.transaction_id = transactionId;
    if (customerName) params.customer_name = customerName;
    if (cashierName) params.cashier_name = cashierName;
    if (from) params.from = from;
    if (to) params.to = to;
    const { data } = await receipts.list(params);
    setList(data || []);
  };

  useRealtime(load, [receiptNumber, transactionId, customerName, cashierName, from, to]);

  const openPreview = async (receipt) => {
    try {
      const { data } = await receipts.get(receipt.id);
      setSelected(data);
      setPreviewOpen(true);
    } catch {
      toast.error('Failed to load receipt');
    }
  };

  const viewReprintHistory = async (receiptId) => {
    try {
      const { data } = await receipts.reprints(receiptId);
      setReprintHistory(data || []);
      setHistoryOpen(true);
    } catch {
      toast.error('Failed to load reprint history');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Receipt History</h1>
      <p className="text-coastal-muted text-sm">Search, audit, and reprint completed transaction receipts.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-coastal-muted" size={18} />
          <input className="input-field pl-10" placeholder="Receipt number..." value={receiptNumber} onChange={(e) => setReceiptNumber(e.target.value)} />
        </div>
        <input className="input-field" placeholder="Transaction / Order ID..." value={transactionId} onChange={(e) => setTransactionId(e.target.value)} />
        <input className="input-field" placeholder="Customer name..." value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
        <input className="input-field" placeholder="Cashier name..." value={cashierName} onChange={(e) => setCashierName(e.target.value)} />
        <input type="date" className="input-field" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" className="input-field" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-coastal-muted text-left">
              <th className="p-4">Receipt #</th>
              <th className="p-4">Order #</th>
              <th className="p-4">Cashier</th>
              <th className="p-4">Customer</th>
              <th className="p-4">Total</th>
              <th className="p-4">Prints</th>
              <th className="p-4">Date</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} className="border-b border-white/5 hover:bg-white/5">
                <td className="p-4 font-mono">{r.receipt_number}</td>
                <td className="p-4 font-mono">{r.order_number}</td>
                <td className="p-4">{r.cashier_name}</td>
                <td className="p-4">{r.customer_name || '—'}</td>
                <td className="p-4 text-coastal-orange font-semibold">{formatCurrency(r.total)}</td>
                <td className="p-4">
                  <span className="text-xs">{r.print_count || 0}</span>
                  {(r.reprint_count || 0) > 0 && (
                    <span className="text-xs text-coastal-muted ml-1">({r.reprint_count} reprints)</span>
                  )}
                </td>
                <td className="p-4 text-coastal-muted text-xs">{formatDate(r.created_at)}</td>
                <td className="p-4">
                  <div className="flex gap-1">
                    <button onClick={() => openPreview(r)} className="p-2 hover:bg-white/10 rounded-lg" title="Preview"><Eye size={16} /></button>
                    <button onClick={() => openPreview(r)} className="p-2 hover:bg-white/10 rounded-lg" title="Reprint"><Printer size={16} /></button>
                    <button onClick={() => viewReprintHistory(r.id)} className="p-2 hover:bg-white/10 rounded-lg" title="Reprint history"><History size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && <p className="p-8 text-center text-coastal-muted">No receipts found</p>}
      </div>

      <ReceiptPreviewModal
        open={previewOpen}
        onClose={() => { setPreviewOpen(false); load(); }}
        receipt={selected}
        onPrinted={() => load()}
        allowReprint
      />

      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="Reprint History" size="md">
        {reprintHistory.length === 0 ? (
          <p className="text-coastal-muted text-center py-6">No reprint records</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {reprintHistory.map((h) => (
              <div key={h.id} className="glass-card p-3 flex justify-between text-sm">
                <div>
                  <p className="font-medium capitalize">{h.action}</p>
                  <p className="text-xs text-coastal-muted">{h.user_name} · {h.paper_size}</p>
                </div>
                <p className="text-xs text-coastal-muted">{formatDate(h.created_at)}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
