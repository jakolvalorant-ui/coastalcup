import { useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { notifications as notifApi } from '../services/api';
import { useRealtime } from '../hooks/useRealtime';
import { formatDate } from '../utils/format';

export default function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);

  const load = async () => {
    const { data } = await notifApi.list();
    setItems(data || []);
  };

  useRealtime(load, []);

  const unread = items.filter((n) => !n.is_read).length;

  const markAll = async () => {
    await notifApi.markAllRead();
    load();
  };

  const markOne = async (id) => {
    await notifApi.markRead(id);
    load();
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative p-2.5 rounded-xl hover:bg-white/10 transition-colors"
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-coastal-orange text-xs font-bold rounded-full flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute right-0 top-full mt-2 w-80 glass-card z-50 max-h-96 overflow-hidden flex flex-col"
            >
              <div className="p-4 border-b border-white/10 flex justify-between items-center">
                <span className="font-semibold">Notifications</span>
                {unread > 0 && (
                  <button onClick={markAll} className="text-xs text-coastal-orange hover:underline">
                    Mark all read
                  </button>
                )}
              </div>
              <div className="overflow-y-auto flex-1">
                {items.length === 0 ? (
                  <p className="p-4 text-coastal-muted text-sm text-center">No notifications</p>
                ) : (
                  items.slice(0, 20).map((n) => (
                    <button
                      key={n.id}
                      onClick={() => markOne(n.id)}
                      className={`w-full text-left p-4 border-b border-white/5 hover:bg-white/5 transition-colors ${
                        !n.is_read ? 'bg-coastal-orange/5' : ''
                      }`}
                    >
                      <p className="font-medium text-sm">{n.title}</p>
                      <p className="text-xs text-coastal-muted mt-1">{n.message}</p>
                      <p className="text-xs text-coastal-muted/60 mt-1">{formatDate(n.created_at)}</p>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
