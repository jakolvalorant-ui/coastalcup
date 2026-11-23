import { useState, useEffect } from 'react';
import { Database, Download, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { backup } from '../../services/api';

export default function Backup() {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const { data } = await backup.list();
    setBackups(data || []);
  };

  useEffect(() => { load(); }, []);

  const createBackup = async () => {
    setLoading(true);
    try {
      await backup.create('manual');
      toast.success('Backup created');
      load();
    } catch {
      toast.error('Backup failed');
    } finally {
      setLoading(false);
    }
  };

  const exportJson = async () => {
    const { data } = await backup.exportJson();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `coastal-cup-export-${Date.now()}.json`;
    a.click();
    toast.success('Exported');
  };

  const exportCsv = async () => {
    const { data } = await backup.exportCsv();
    const blob = new Blob([data], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'orders.csv';
    a.click();
  };

  const restore = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const data = JSON.parse(text);
      if (!confirm('Restore will overwrite current data. Continue?')) return;
      await backup.restore(data);
      toast.success('Restored! Refresh the page.');
    };
    input.click();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Backup & Restore</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button onClick={createBackup} disabled={loading} className="glass-card p-6 text-left hover:border-coastal-orange/50 transition-colors">
          <Database className="text-coastal-orange mb-3" size={28} />
          <p className="font-semibold">Create Backup</p>
          <p className="text-sm text-coastal-muted mt-1">Manual snapshot</p>
        </button>
        <button onClick={exportJson} className="glass-card p-6 text-left hover:border-coastal-orange/50 transition-colors">
          <Download className="text-coastal-orange mb-3" size={28} />
          <p className="font-semibold">Export JSON</p>
          <p className="text-sm text-coastal-muted mt-1">Full database export</p>
        </button>
        <button onClick={restore} className="glass-card p-6 text-left hover:border-coastal-orange/50 transition-colors">
          <Upload className="text-coastal-orange mb-3" size={28} />
          <p className="font-semibold">Restore</p>
          <p className="text-sm text-coastal-muted mt-1">Import JSON backup</p>
        </button>
      </div>
      <button onClick={exportCsv} className="btn-secondary">Export Orders CSV</button>
      {backups.length > 0 && (
        <div className="glass-card p-4">
          <h3 className="font-semibold mb-3">Recent Backups</h3>
          {backups.map((b) => (
            <div key={b.id} className="flex justify-between py-2 border-b border-white/5 text-sm">
              <span>{b.filename}</span>
              <span className="text-coastal-muted">{new Date(b.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
