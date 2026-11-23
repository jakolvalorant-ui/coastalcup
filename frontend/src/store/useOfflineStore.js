import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useOfflineStore = create(
  persist(
    (set, get) => ({
      isOnline: navigator.onLine,
      pendingOrders: [],

      setOnline: (online) => set({ isOnline: online }),

      queueOrder: (orderData) => {
        set((s) => ({
          pendingOrders: [...s.pendingOrders, { ...orderData, queuedAt: new Date().toISOString() }],
        }));
      },

      clearPending: () => set({ pendingOrders: [] }),

      removePending: (index) => {
        set((s) => ({
          pendingOrders: s.pendingOrders.filter((_, i) => i !== index),
        }));
      },
    }),
    { name: 'cc-offline' }
  )
);

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => useOfflineStore.getState().setOnline(true));
  window.addEventListener('offline', () => useOfflineStore.getState().setOnline(false));
}
