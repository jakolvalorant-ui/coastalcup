import { useState } from 'react';
import toast from 'react-hot-toast';
import { auth } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';

export default function Settings() {
  const { user, refreshUser } = useAuthStore();
  const [form, setForm] = useState({
    username: user?.username || '',
    email: user?.email || '',
    currentPassword: '',
    newPassword: '',
    profile_picture: user?.profile_picture || '',
  });

  const save = async () => {
    try {
      const { data } = await auth.updateProfile(form);
      useAuthStore.getState().setUser(data);
      toast.success('Profile updated');
      setForm((f) => ({ ...f, currentPassword: '', newPassword: '' }));
    } catch (e) {
      toast.error(e.response?.data?.error || 'Update failed');
    }
  };

  const handleImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, profile_picture: reader.result }));
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6 max-w-xl">
      <h1 className="font-display text-2xl font-bold">Account Settings</h1>
      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-coastal-brown overflow-hidden flex items-center justify-center text-2xl font-bold">
            {form.profile_picture ? (
              <img src={form.profile_picture} alt="" className="w-full h-full object-cover" />
            ) : (
              user?.username?.[0]?.toUpperCase()
            )}
          </div>
          <input type="file" accept="image/*" onChange={handleImage} className="text-sm" />
        </div>
        <input className="input-field" placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        <input className="input-field" type="email" autoComplete="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <hr className="border-white/10" />
        <p className="text-sm text-coastal-muted">Change password</p>
        <p className="text-xs text-coastal-muted">Required to change your email or password.</p>
        <input type="password" autoComplete="current-password" className="input-field" placeholder="Current password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
        <input type="password" autoComplete="new-password" className="input-field" placeholder="New password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
        <button onClick={save} className="btn-primary w-full">Save Changes</button>
      </div>
    </div>
  );
}
