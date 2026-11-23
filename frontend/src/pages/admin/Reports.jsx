import { useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { analytics } from '../../services/api';

export default function Reports() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const download = async (type) => {
    try {
      const params = {};
      if (from) params.from = from;
      if (to) params.to = to;
      const fn = type === 'excel' ? analytics.exportExcel : analytics.exportPdf;
      const { data } = await fn(params);
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = type === 'excel' ? 'coastal-cup-sales.xlsx' : 'coastal-cup-report.pdf';
      a.click();
      toast.success('Download started');
    } catch {
      toast.error('Export failed');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Reports & Export</h1>
      <div className="glass-card p-6 max-w-lg space-y-4">
        <p className="text-coastal-muted text-sm">Export sales data as PDF or Excel</p>
        <div className="grid grid-cols-2 gap-3">
          <input type="date" className="input-field" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" className="input-field" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="flex gap-3">
          <button onClick={() => download('excel')} className="btn-primary flex-1 flex items-center justify-center gap-2">
            <FileSpreadsheet size={18} /> Excel
          </button>
          <button onClick={() => download('pdf')} className="btn-secondary flex-1 flex items-center justify-center gap-2">
            <FileText size={18} /> PDF
          </button>
        </div>
      </div>
    </div>
  );
}
