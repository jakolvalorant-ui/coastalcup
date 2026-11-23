import { useState } from 'react';
import { Plus, Pencil, Trash2, Image } from 'lucide-react';
import toast from 'react-hot-toast';
import { menu } from '../../services/api';
import { useRealtime } from '../../hooks/useRealtime';
import { formatCurrency, CATEGORIES } from '../../utils/format';
import { resolveImageUrl } from '../../utils/imageUrl';
import Modal from '../../components/ui/Modal';

const empty = { name: '', description: '', category: 'Premium Coffee', price: 0, has_temperature: false, is_available: true, stock_count: 0, image_url: '' };

export default function MenuManagement() {
  const [items, setItems] = useState([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);

  const load = async () => {
    const { data } = await menu.list();
    setItems(data || []);
  };
  useRealtime(load, []);

  const openCreate = () => { setForm(empty); setEditId(null); setModal(true); };
  const openEdit = (item) => { setForm(item); setEditId(item.id); setModal(true); };

  const handleImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { data } = await menu.upload(file);
    setForm((f) => ({ ...f, image_url: data.url }));
    toast.success('Image uploaded');
  };

  const save = async () => {
    try {
      if (editId) await menu.update(editId, form);
      else await menu.create(form);
      toast.success(editId ? 'Updated' : 'Created');
      setModal(false);
      load();
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed');
    }
  };

  const remove = async (id) => {
    if (!confirm('Delete this menu item?')) return;
    await menu.delete(id);
    toast.success('Deleted');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="font-display text-2xl font-bold">Menu Management</h1>
          <p className="text-coastal-muted text-sm">{items.length} products</p>
        </div>
        <button onClick={openCreate} className="btn-primary flex items-center gap-2"><Plus size={18} /> Add Item</button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {items.map((item) => (
          <div key={item.id} className="glass-card overflow-hidden group">
            <div className="h-36 bg-coastal-brown/30 flex items-center justify-center">
              {resolveImageUrl(item.image_url) ? (
                <img src={resolveImageUrl(item.image_url)} alt={item.name} className="w-full h-full object-cover" loading="lazy" />
              ) : (
                <Image className="text-coastal-muted" size={40} />
              )}
            </div>
            <div className="p-4">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-semibold">{item.name}</h3>
                  <p className="text-xs text-coastal-muted">{item.category}</p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${item.is_available ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                  {item.is_available ? 'Available' : 'Unavailable'}
                </span>
              </div>
              <p className="text-coastal-orange font-bold mt-2">{formatCurrency(item.price)}</p>
              <p className="text-xs text-coastal-muted">Stock: {item.stock_count}</p>
              <div className="flex gap-2 mt-3">
                <button onClick={() => openEdit(item)} className="btn-secondary flex-1 text-sm py-2"><Pencil size={14} className="inline mr-1" />Edit</button>
                <button onClick={() => remove(item.id)} className="p-2 text-red-400 hover:bg-red-400/10 rounded-xl"><Trash2 size={16} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editId ? 'Edit Menu Item' : 'Add Menu Item'} size="lg">
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="text-sm text-coastal-muted">Image</label>
            <input type="file" accept="image/*" onChange={handleImage} className="input-field mt-1" />
            {resolveImageUrl(form.image_url) && (
              <img src={resolveImageUrl(form.image_url)} alt="Preview" className="mt-2 h-32 w-full object-cover rounded-xl" />
            )}
          </div>
          <input className="input-field col-span-2" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <textarea className="input-field col-span-2" placeholder="Description" rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input type="number" className="input-field" placeholder="Price" value={form.price} onChange={(e) => setForm({ ...form, price: parseFloat(e.target.value) })} />
          <input type="number" className="input-field" placeholder="Stock" value={form.stock_count} onChange={(e) => setForm({ ...form, stock_count: parseInt(e.target.value) })} />
          <label className="flex items-center gap-2 col-span-2">
            <input type="checkbox" checked={form.has_temperature} onChange={(e) => setForm({ ...form, has_temperature: e.target.checked })} />
            <span className="text-sm">Hot/Iced option</span>
          </label>
          <label className="flex items-center gap-2 col-span-2">
            <input type="checkbox" checked={form.is_available} onChange={(e) => setForm({ ...form, is_available: e.target.checked })} />
            <span className="text-sm">Available</span>
          </label>
        </div>
        <button onClick={save} className="btn-primary w-full mt-6">Save</button>
      </Modal>
    </div>
  );
}
