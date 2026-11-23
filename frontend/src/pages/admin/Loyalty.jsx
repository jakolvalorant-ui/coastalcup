import { useState } from 'react';
import { Plus, QrCode, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { loyalty } from '../../services/api';
import { useRealtime } from '../../hooks/useRealtime';
import Modal from '../../components/ui/Modal';

export default function Loyalty() {
  const [customers, setCustomers] = useState([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '' });
  const [scanCode, setScanCode] = useState('');
  const [scanned, setScanned] = useState(null);
  const [qrImg, setQrImg] = useState(null);

  const load = async () => {
    const { data } = await loyalty.customers();
    setCustomers(data || []);
  };
  useRealtime(load, []);

  const create = async () => {
    await loyalty.createCustomer(form);
    toast.success('Customer created');
    setModal(false);
    load();
  };

  const handleScan = async () => {
    try {
      const { data } = await loyalty.scan(scanCode);
      setScanned(data);
      toast.success(`Found: ${data.name}`);
    } catch {
      toast.error('Customer not found');
    }
  };

  const showQr = async (id) => {
    const { data } = await loyalty.qr(id);
    setQrImg(data.qr);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="font-display text-2xl font-bold">Loyalty Rewards</h1>
        <button onClick={() => setModal(true)} className="btn-primary flex items-center gap-2"><Plus size={18} /> Add Customer</button>
      </div>

      <div className="glass-card p-4 flex gap-3">
        <input className="input-field flex-1" placeholder="Scan loyalty code..." value={scanCode} onChange={(e) => setScanCode(e.target.value)} />
        <button onClick={handleScan} className="btn-primary flex items-center gap-2"><Search size={18} /> Lookup</button>
      </div>

      {scanned && (
        <div className="glass-card p-5 border border-coastal-orange/30">
          <h3 className="font-bold text-lg">{scanned.name}</h3>
          <p className="text-coastal-orange text-2xl font-bold mt-2">{scanned.points} points</p>
          <p className="text-sm text-coastal-muted">Code: {scanned.loyalty_code}</p>
        </div>
      )}

      <div className="grid gap-3">
        {customers.map((c) => (
          <div key={c.id} className="glass-card p-4 flex justify-between items-center">
            <div>
              <p className="font-semibold">{c.name}</p>
              <p className="text-sm text-coastal-muted">{c.loyalty_code} · {c.points} pts</p>
            </div>
            <button onClick={() => showQr(c.id)} className="btn-secondary text-sm flex items-center gap-1">
              <QrCode size={16} /> QR
            </button>
          </div>
        ))}
      </div>

      {qrImg && (
        <Modal open={!!qrImg} onClose={() => setQrImg(null)} title="Loyalty QR">
          <img src={qrImg} alt="QR" className="mx-auto w-48 h-48" />
        </Modal>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title="New Customer">
        <div className="space-y-3">
          <input className="input-field" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="input-field" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="input-field" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <button onClick={create} className="btn-primary w-full mt-4">Create</button>
      </Modal>
    </div>
  );
}
