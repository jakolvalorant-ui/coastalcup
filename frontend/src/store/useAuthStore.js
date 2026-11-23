import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { auth } from '../services/api';

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isLoading: false,

      login: async (email, password, remember) => {
        set({ isLoading: true });
        try {
          const { data } = await auth.login({ email, password, remember });
          localStorage.setItem('cc_token', data.token);
          localStorage.setItem('cc_user', JSON.stringify(data.user));
          set({ user: data.user, token: data.token, isLoading: false });
          return data;
        } catch (e) {
          set({ isLoading: false });
          throw e;
        }
      },

      logout: () => {
        localStorage.removeItem('cc_token');
        localStorage.removeItem('cc_user');
        set({ user: null, token: null });
      },

      refreshUser: async () => {
        try {
          const { data } = await auth.me();
          set({ user: data });
          localStorage.setItem('cc_user', JSON.stringify(data));
        } catch {
          get().logout();
        }
      },

      setUser: (user) => set({ user }),
    }),
    {
      name: 'cc-auth',
      partialize: (s) => ({ user: s.user, token: s.token }),
    }
  )
);
