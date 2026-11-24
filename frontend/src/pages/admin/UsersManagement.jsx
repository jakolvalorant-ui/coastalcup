import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { users, auth } from '../../services/api';
import { useRealtime } from '../../hooks/useRealtime';
import Modal from '../../components/ui/Modal';

export default function UsersManagement() {
  const [list, setList] = useState([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ email: '', username: '', password: '', role: 'cashier' });

  const load = async () => {
    const { data } = await users.list();
    setList(data || []);
  };
  useRealtime(load, []);

  const register = async () => {
    try {
      await auth.register(form);
      toast.success('Cashier created');
      setModal(false);
      setForm({ email: '', username: '', password: '', role: 'cashier' });
      load();
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="font-display text-2xl font-bold">Users</h1>
        <button onClick={() => setModal(true)} className="btn-primary flex items-center gap-2">
          <UserPlus size={18} /> Register Cashier
        </button>
      </div>
      <div className="glass-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-coastal-muted text-left">
              <th className="p-4">Username</th>
              <th className="p-4">Email</th>
              <th className="p-4">Role</th>
              <th className="p-4">Status</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.id} className="border-b border-white/5">
                <td className="p-4 font-medium">{u.username}</td>
                <td className="p-4">{u.email}</td>
                <td className="p-4 capitalize">{u.role}</td>
                <td className="p-4">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${u.is_active ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                    {u.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={modal} onClose={() => setModal(false)} title="Register Cashier">
        <div className="space-y-3">
          <input className="input-field" type="email" autoComplete="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="input-field" placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          <input type="password" autoComplete="new-password" className="input-field" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
        <button onClick={register} className="btn-primary w-full mt-4">Create Account</button>
      </Modal>
    </div>
  );
}
