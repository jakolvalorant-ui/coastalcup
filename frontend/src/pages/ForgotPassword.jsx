import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Coffee } from 'lucide-react';
import toast from 'react-hot-toast';
import { auth } from '../services/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [devLink, setDevLink] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await auth.forgotPassword(email);
      toast.success(data.message);
      if (data.reset_url) setDevLink(data.reset_url);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-coastal-black">
      <div className="w-full max-w-md glass-card p-8">
        <div className="text-center mb-6">
          <Coffee className="mx-auto text-coastal-orange mb-3" size={32} />
          <h1 className="font-display text-2xl font-bold">Reset Password</h1>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck="false"
            className="input-field"
            placeholder="your@email.com"
            required
          />
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>
        {devLink && (
          <p className="mt-4 text-xs text-coastal-orange break-all">
            Dev link: <a href={devLink}>{devLink}</a>
          </p>
        )}
        <Link to="/login" className="block text-center mt-4 text-sm text-coastal-muted hover:text-coastal-orange">
          Back to login
        </Link>
      </div>
    </div>
  );
}
