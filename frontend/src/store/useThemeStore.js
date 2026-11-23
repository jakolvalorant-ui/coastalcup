import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useThemeStore = create(
  persist(
    (set) => ({
      theme: 'dark',
      toggle: () =>
        set((s) => {
          const next = s.theme === 'dark' ? 'light' : 'dark';
          document.documentElement.classList.toggle('light', next === 'light');
          return { theme: next };
        }),
      init: () => {
        const theme = useThemeStore.getState().theme;
        document.documentElement.classList.toggle('light', theme === 'light');
      },
    }),
    { name: 'cc-theme' }
  )
);
