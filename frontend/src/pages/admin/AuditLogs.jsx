import { useState } from 'react';
import { audit } from '../../services/api';
import { useRealtime } from '../../hooks/useRealtime';
import { formatDate } from '../../utils/format';

export default function AuditLogs() {
  const [data, setData] = useState({ auditLogs: [], activityLogs: [] });
  const [tab, setTab] = useState('audit');

  const load = async () => {
    const { data: d } = await audit.list();
    setData(d);
  };
  useRealtime(load, []);

  const logs = tab === 'audit' ? data.auditLogs : data.activityLogs;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Audit & Activity Logs</h1>
      <div className="flex gap-2">
        {['audit', 'activity'].map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-xl text-sm font-medium capitalize ${tab === t ? 'bg-coastal-orange/20 text-coastal-orange' : 'bg-white/5'}`}>
            {t} Logs
          </button>
        ))}
      </div>
      <div className="glass-card divide-y divide-white/5 max-h-[70vh] overflow-y-auto">
        {logs?.map((l) => (
          <div key={l.id} className="p-4 flex justify-between gap-4">
            <div>
              <p className="font-medium text-sm">{l.action}</p>
              <p className="text-xs text-coastal-muted">{l.username || 'System'} · {l.entity_type} {l.entity_id || ''}</p>
            </div>
            <span className="text-xs text-coastal-muted whitespace-nowrap">{formatDate(l.created_at)}</span>
          </div>
        ))}
        {!logs?.length && <p className="p-8 text-center text-coastal-muted">No logs yet</p>}
      </div>
    </div>
  );
}
