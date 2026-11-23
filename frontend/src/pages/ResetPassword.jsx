import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { auth } from '../services/api';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await auth.resetPassword({ token, password });
      toast.success('Password reset! Please login.');
      navigate('/login');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-coastal-black">
      <div className="w-full max-w-md glass-card p-8">
        <h1 className="font-display text-2xl font-bold mb-6">Set New Password</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input-field"
            placeholder="New password (min 6 chars)"
            minLength={6}
            required
          />
          <button type="submit" disabled={loading || !token} className="btn-primary w-full">
            Reset Password
          </button>
        </form>
        <Link to="/login" className="block text-center mt-4 text-sm text-coastal-muted">Back to login</Link>
      </div>
    </div>
  );
}
