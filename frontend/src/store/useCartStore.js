import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],
      discount: 0,
      loyaltyDiscount: 0,
      customer: null,
      notes: '',

      addItem: (product, options = {}) => {
        const { temperature = null, quantity = 1 } = options;
        const key = `${product.id}-${temperature || 'none'}`;
        set((s) => {
          const existing = s.items.find((i) => i.key === key);
          if (existing) {
            return {
              items: s.items.map((i) =>
                i.key === key ? { ...i, quantity: i.quantity + quantity } : i
              ),
            };
          }
          return {
            items: [
              ...s.items,
              {
                key,
                menu_item_id: product.id,
                name: product.name,
                unit_price: product.price,
                quantity,
                temperature,
                has_temperature: product.has_temperature,
                subtotal: product.price * quantity,
              },
            ],
          };
        });
        get().recalc();
      },

      updateQuantity: (key, quantity) => {
        if (quantity <= 0) {
          get().removeItem(key);
          return;
        }
        set((s) => ({
          items: s.items.map((i) =>
            i.key === key
              ? { ...i, quantity, subtotal: i.unit_price * quantity }
              : i
          ),
        }));
        get().recalc();
      },

      removeItem: (key) => {
        set((s) => ({ items: s.items.filter((i) => i.key !== key) }));
        get().recalc();
      },

      setDiscount: (amount) => set({ discount: amount }),
      setLoyaltyDiscount: (amount) => set({ loyaltyDiscount: amount }),
      setCustomer: (customer) => set({ customer }),
      setNotes: (notes) => set({ notes }),

      recalc: () => {
        set((s) => ({
          items: s.items.map((i) => ({ ...i, subtotal: i.unit_price * i.quantity })),
        }));
      },

      getTotals: () => {
        const { items, discount, loyaltyDiscount } = get();
        const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
        const totalDiscount = (discount || 0) + (loyaltyDiscount || 0);
        const total = Math.round(Math.max(0, subtotal - totalDiscount) * 100) / 100;
        return { subtotal, discount: totalDiscount, total };
      },

      clear: () =>
        set({ items: [], discount: 0, loyaltyDiscount: 0, customer: null, notes: '' }),

      saveDraft: () => {
        const state = get();
        const drafts = JSON.parse(localStorage.getItem('cc_drafts') || '[]');
        drafts.push({
          id: Date.now(),
          ...state,
          savedAt: new Date().toISOString(),
        });
        localStorage.setItem('cc_drafts', JSON.stringify(drafts));
      },

      loadDraft: (draft) => {
        set({
          items: draft.items || [],
          discount: draft.discount || 0,
          loyaltyDiscount: draft.loyaltyDiscount || 0,
          customer: draft.customer || null,
          notes: draft.notes || '',
        });
      },
    }),
    { name: 'cc-cart' }
  )
);
