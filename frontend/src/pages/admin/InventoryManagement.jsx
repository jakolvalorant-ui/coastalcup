import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { inventory } from '../../services/api';
import { useRealtime } from '../../hooks/useRealtime';
import { formatDate } from '../../utils/format';
import { resolveImageUrl } from '../../utils/imageUrl';
import Modal from '../../components/ui/Modal';

const empty = { name: '', category: 'Ingredients', quantity: 0, unit: 'pcs', low_stock_threshold: 10, supplier: '', image_url: '' };

export default function InventoryManagement() {
  const [items, setItems] = useState([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);

  const load = async () => {
    const { data } = await inventory.list();
    setItems(data || []);
  };
  useRealtime(load, []);

  const save = async () => {
    try {
      if (editId) await inventory.update(editId, form);
      else await inventory.create(form);
      toast.success('Saved');
      setModal(false);
      load();
    } catch (e) {
      toast.error('Failed');
    }
  };

  const statusColor = (s) =>
    s === 'in_stock' ? 'text-green-400' : s === 'low_stock' ? 'text-yellow-400' : 'text-red-400';

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="font-display text-2xl font-bold">Inventory</h1>
        <button onClick={() => { setForm(empty); setEditId(null); setModal(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> Add Item
        </button>
      </div>

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-coastal-muted text-left">
              <th className="p-4 w-16"></th>
              <th className="p-4">Item</th>
              <th className="p-4">Category</th>
              <th className="p-4">Qty</th>
              <th className="p-4">Status</th>
              <th className="p-4">Supplier</th>
              <th className="p-4">Updated</th>
              <th className="p-4"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-b border-white/5 hover:bg-white/5">
                <td className="p-4">
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-coastal-brown/30">
                    {resolveImageUrl(i.image_url) ? (
                      <img src={resolveImageUrl(i.image_url)} alt="" className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-coastal-muted text-xs">—</div>
                    )}
                  </div>
                </td>
                <td className="p-4 font-medium">{i.name}</td>
                <td className="p-4 text-coastal-muted">{i.category}</td>
                <td className="p-4">{i.quantity} {i.unit}</td>
                <td className={`p-4 capitalize ${statusColor(i.status)}`}>{i.status?.replace('_', ' ')}</td>
                <td className="p-4 text-coastal-muted">{i.supplier || '—'}</td>
                <td className="p-4 text-coastal-muted text-xs">{formatDate(i.last_updated)}</td>
                <td className="p-4">
                  <div className="flex gap-2">
                    <button onClick={() => { setForm(i); setEditId(i.id); setModal(true); }} className="p-1.5 hover:bg-white/10 rounded-lg"><Pencil size={16} /></button>
                    <button onClick={async () => { await inventory.delete(i.id); load(); }} className="p-1.5 text-red-400 hover:bg-red-400/10 rounded-lg"><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <p className="p-8 text-center text-coastal-muted">No inventory items</p>}
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editId ? 'Edit' : 'Add Inventory'}>
        <div className="space-y-3">
          <input className="input-field" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="input-field" placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <input type="number" className="input-field" placeholder="Quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: parseFloat(e.target.value) })} />
            <input className="input-field" placeholder="Unit" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
          </div>
          <input type="number" className="input-field" placeholder="Low stock threshold" value={form.low_stock_threshold} onChange={(e) => setForm({ ...form, low_stock_threshold: parseFloat(e.target.value) })} />
          <input className="input-field" placeholder="Supplier" value={form.supplier || ''} onChange={(e) => setForm({ ...form, supplier: e.target.value })} />
        </div>
        <button onClick={save} className="btn-primary w-full mt-4">Save</button>
      </Modal>
    </div>
  );
}
