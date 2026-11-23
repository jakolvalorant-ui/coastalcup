import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Plus, Minus, Trash2, Coffee, LogOut, Wifi, WifiOff,
  Save, X, CreditCard, QrCode, Mail, Printer, FolderOpen,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { menu, orders, loyalty, receipts } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { useCartStore } from '../../store/useCartStore';
import { useOfflineStore } from '../../store/useOfflineStore';
import { useRealtime } from '../../hooks/useRealtime';
import { formatCurrency, CATEGORIES, PAYMENT_METHODS } from '../../utils/format';
import { resolveImageUrl } from '../../utils/imageUrl';
import Modal from '../../components/ui/Modal';
import ReceiptPreviewModal from '../../components/receipt/ReceiptPreviewModal';

export default function POS() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const isOnline = useOfflineStore((s) => s.isOnline);
  const queueOrder = useOfflineStore((s) => s.queueOrder);
  const pendingOrders = useOfflineStore((s) => s.pendingOrders);
  const clearPending = useOfflineStore((s) => s.clearPending);

  const [products, setProducts] = useState([]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [loyaltyCode, setLoyaltyCode] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [qrData, setQrData] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [tempModal, setTempModal] = useState(null);
  const [receiptEmail, setReceiptEmail] = useState('');
  const [lastOrder, setLastOrder] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [drafts, setDrafts] = useState([]);

  const { items, addItem, updateQuantity, removeItem, clear, discount, setDiscount, loyaltyDiscount, setLoyaltyDiscount, customer, setCustomer, notes, setNotes, getTotals, saveDraft, loadDraft } = useCartStore();
  const totals = getTotals();

  const loadMenu = useCallback(async () => {
    const { data } = await menu.list();
    setProducts((data || []).filter((p) => p.is_available));
  }, []);

  useRealtime(loadMenu, []);

  useEffect(() => {
    if (isOnline && pendingOrders.length > 0) {
      syncOffline();
    }
  }, [isOnline]);

  const syncOffline = async () => {
    try {
      await orders.syncOffline(pendingOrders);
      clearPending();
      toast.success('Offline orders synced');
    } catch {
      toast.error('Sync failed — will retry');
    }
  };

  const filtered = products.filter((p) => {
    const matchCat = category === 'All' || p.category === category;
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const handleProductClick = (product) => {
    if (product.has_temperature) {
      setTempModal(product);
    } else {
      addItem(product);
      toast.success(`Added ${product.name}`, { duration: 1000 });
    }
  };

  const addWithTemp = (temp) => {
    if (tempModal) {
      addItem(tempModal, { temperature: temp });
      setTempModal(null);
    }
  };

  const applyDiscount = () => {
    setDiscount(parseFloat(discountInput) || 0);
  };

  const lookupLoyalty = async () => {
    try {
      const { data } = await loyalty.scan(loyaltyCode);
      setCustomer(data);
      toast.success(`${data.name} — ${data.points} points`);
    } catch {
      toast.error('Customer not found');
    }
  };

  const applyRedeem = async () => {
    const { data } = await loyalty.redeemValue(redeemPoints);
    setLoyaltyDiscount(data.discountValue);
    toast.success(`₱${data.discountValue} loyalty discount applied`);
  };

  const generateQR = async () => {
    const { data } = await orders.qrPayment({ amount: totals.total, method: paymentMethod });
    setQrData(data);
  };

  const completeOrder = async (status = 'completed') => {
    if (items.length === 0) return toast.error('Cart is empty');
    if (status === 'completed' && paymentMethod === 'cash') {
      const received = parseFloat(cashReceived);
      if (!received || received < totals.total) {
        return toast.error('Cash received must cover the total');
      }
    }
    if (status === 'completed' && ['gcash', 'maya', 'qr'].includes(paymentMethod) && !qrData) {
      return toast.error('Generate and confirm QR payment first');
    }
    setProcessing(true);

    const payload = {
      items: items.map((i) => ({
        menu_item_id: i.menu_item_id,
        name: i.name,
        quantity: i.quantity,
        unit_price: i.unit_price,
        temperature: i.temperature,
        notes: i.notes,
        subtotal: i.subtotal,
      })),
      discount,
      paymentMethod,
      cashReceived: paymentMethod === 'cash' ? parseFloat(cashReceived) : null,
      customerId: customer?.id,
      loyaltyPointsRedeemed: redeemPoints,
      notes,
      status,
      qrPaymentRef: qrData?.ref,
      receiptEmail: receiptEmail || undefined,
    };

    try {
      if (!isOnline) {
        queueOrder(payload);
        toast.success('Order queued offline');
        clear();
        setCheckoutOpen(false);
        return;
      }
      const { data } = await orders.create(payload);
      setLastOrder(data);
      toast.success(`Order ${data.order_number} complete!`);
      if (receiptEmail) {
        await orders.emailReceipt(data.id, receiptEmail);
      }
      if (data.receipt) {
        setReceiptPreview(data.receipt);
        setReceiptModalOpen(true);
      }
      clear();
      setCheckoutOpen(false);
      setQrData(null);
      setCashReceived('');
      setDiscountInput('');
      setRedeemPoints(0);
      loadMenu();
    } catch (e) {
      toast.error(e.response?.data?.error || 'Order failed');
    } finally {
      setProcessing(false);
    }
  };

  const openLastReceipt = async () => {
    if (!lastOrder?.id) return;
    try {
      const { data } = await receipts.getByOrder(lastOrder.id);
      setReceiptPreview(data);
      setReceiptModalOpen(true);
    } catch {
      toast.error('Receipt not available');
    }
  };

  const openDrafts = () => {
    const list = JSON.parse(localStorage.getItem('cc_drafts') || '[]');
    setDrafts(list.reverse());
    setDraftsOpen(true);
  };

  const handleLoadDraft = (draft) => {
    loadDraft(draft);
    setDraftsOpen(false);
    toast.success('Draft loaded');
  };

  const handleSaveDraft = () => {
    saveDraft();
    toast.success('Draft saved');
  };

  const deleteDraft = (id) => {
    const list = JSON.parse(localStorage.getItem('cc_drafts') || '[]').filter((d) => d.id !== id);
    localStorage.setItem('cc_drafts', JSON.stringify(list));
    setDrafts(list.reverse());
    toast.success('Draft removed');
  };

  const change = paymentMethod === 'cash' && cashReceived
    ? Math.max(0, parseFloat(cashReceived) - totals.total)
    : 0;

  return (
    <div className="h-screen flex flex-col bg-coastal-black overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 bg-coastal-dark border-b border-coastal-brown/30 no-print">
        <div className="flex items-center gap-3">
          <Coffee className="text-coastal-orange" size={28} />
          <div>
            <h1 className="font-display font-bold text-lg leading-none">Coastal Cup</h1>
            <p className="text-xs text-coastal-muted">{user?.username} · POS</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full ${isOnline ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
            {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
            {isOnline ? 'Online' : 'Offline'}
          </span>
          {user?.role === 'admin' && (
            <button onClick={() => navigate('/admin')} className="btn-secondary text-sm py-2">Admin</button>
          )}
          <button onClick={() => { logout(); navigate('/login'); }} className="p-2 text-red-400 hover:bg-red-400/10 rounded-xl">
            <LogOut size={20} />
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Products */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-3 space-y-3 border-b border-coastal-brown/20 no-print">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-coastal-muted" size={18} />
              <input
                className="input-field pl-10 py-2.5"
                placeholder="Search products..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {['All', ...CATEGORIES].map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                    category === c ? 'bg-coastal-orange text-white' : 'bg-coastal-brown/30 text-coastal-sand hover:bg-coastal-brown/50'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 content-start">
            {filtered.map((p) => {
              const imgSrc = resolveImageUrl(p.image_url);
              return (
              <motion.button
                key={p.id}
                whileTap={{ scale: 0.95 }}
                onClick={() => handleProductClick(p)}
                className="glass-card p-3 text-left hover:border-coastal-orange/40 transition-all active:bg-coastal-orange/10"
              >
                <div className="h-20 bg-coastal-brown/30 rounded-lg mb-2 flex items-center justify-center overflow-hidden">
                  {imgSrc ? (
                    <img src={imgSrc} alt={p.name} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <Coffee className="text-coastal-muted" size={28} />
                  )}
                </div>
                <p className="font-medium text-sm leading-tight line-clamp-2">{p.name}</p>
                <p className="text-coastal-orange font-bold mt-1">{formatCurrency(p.price)}</p>
              </motion.button>
            );
            })}
            {filtered.length === 0 && (
              <p className="col-span-full text-center text-coastal-muted py-12">No products — add menu items in Admin</p>
            )}
          </div>
        </div>

        {/* Cart */}
        <div className="w-full sm:w-96 bg-coastal-dark border-l border-coastal-brown/30 flex flex-col">
          <div className="p-4 border-b border-coastal-brown/30 flex justify-between items-center">
            <h2 className="font-semibold">Order ({items.length})</h2>
            <div className="flex gap-1">
              <button onClick={openDrafts} className="p-2 hover:bg-white/10 rounded-lg" title="Load draft"><FolderOpen size={18} /></button>
              <button onClick={handleSaveDraft} className="p-2 hover:bg-white/10 rounded-lg" title="Save draft"><Save size={18} /></button>
              {items.length > 0 && (
                <button onClick={clear} className="p-2 text-red-400 hover:bg-red-400/10 rounded-lg"><Trash2 size={18} /></button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            <AnimatePresence>
              {items.map((item) => (
                <motion.div
                  key={item.key}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="glass-card p-3"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-medium text-sm">{item.name}</p>
                      {item.temperature && <p className="text-xs text-coastal-muted capitalize">{item.temperature}</p>}
                    </div>
                    <p className="text-coastal-orange font-semibold text-sm">{formatCurrency(item.subtotal)}</p>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-2">
                      <button onClick={() => updateQuantity(item.key, item.quantity - 1)} className="w-8 h-8 rounded-lg bg-coastal-brown/50 flex items-center justify-center"><Minus size={14} /></button>
                      <span className="w-6 text-center font-medium">{item.quantity}</span>
                      <button onClick={() => updateQuantity(item.key, item.quantity + 1)} className="w-8 h-8 rounded-lg bg-coastal-orange/30 flex items-center justify-center"><Plus size={14} /></button>
                    </div>
                    <button onClick={() => removeItem(item.key)} className="text-red-400 p-1"><X size={16} /></button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {items.length === 0 && (
              <p className="text-center text-coastal-muted py-8 text-sm">Tap products to add</p>
            )}
          </div>

          <div className="p-4 border-t border-coastal-brown/30 space-y-2">
            <textarea
              className="input-field text-sm py-2"
              placeholder="Order notes..."
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-coastal-muted"><span>Subtotal</span><span>{formatCurrency(totals.subtotal)}</span></div>
              {totals.discount > 0 && <div className="flex justify-between text-green-400"><span>Discount</span><span>-{formatCurrency(totals.discount)}</span></div>}
              <div className="flex justify-between text-lg font-bold text-coastal-cream pt-1 border-t border-white/10">
                <span>Total</span><span className="text-coastal-orange">{formatCurrency(totals.total)}</span>
              </div>
            </div>
            <button
              onClick={() => setCheckoutOpen(true)}
              disabled={items.length === 0}
              className="btn-primary w-full py-4 text-lg disabled:opacity-40"
            >
              Checkout
            </button>
          </div>
        </div>
      </div>

      {/* Drafts Modal */}
      <Modal open={draftsOpen} onClose={() => setDraftsOpen(false)} title="Saved Drafts" size="md">
        {drafts.length === 0 ? (
          <p className="text-coastal-muted text-center py-8">No saved drafts</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {drafts.map((d) => (
              <div key={d.id} className="glass-card p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-sm">{d.items?.length || 0} items</p>
                  <p className="text-xs text-coastal-muted">{new Date(d.savedAt).toLocaleString()}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleLoadDraft(d)} className="btn-primary text-sm py-2">Load</button>
                  <button onClick={() => deleteDraft(d.id)} className="p-2 text-red-400 hover:bg-red-400/10 rounded-lg"><Trash2 size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Temperature Modal */}
      <Modal open={!!tempModal} onClose={() => setTempModal(null)} title="Select Temperature" size="sm">
        <div className="grid grid-cols-2 gap-3">
          {['hot', 'iced'].map((t) => (
            <button key={t} onClick={() => addWithTemp(t)} className="btn-primary py-6 capitalize text-lg">{t}</button>
          ))}
        </div>
      </Modal>

      {/* Checkout Modal */}
      <Modal open={checkoutOpen} onClose={() => setCheckoutOpen(false)} title="Checkout" size="lg">
        <div className="space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <p className="text-sm text-coastal-muted mb-2">Payment Method</p>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => { setPaymentMethod(m.id); setQrData(null); }}
                  className={`p-3 rounded-xl text-sm font-medium transition-all ${
                    paymentMethod === m.id ? 'bg-coastal-orange/30 border border-coastal-orange text-coastal-orange' : 'bg-coastal-brown/30'
                  }`}
                >
                  <span className="text-lg block mb-1">{m.icon}</span>
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {paymentMethod === 'cash' && (
            <div>
              <input
                type="number"
                className="input-field text-xl"
                placeholder="Cash received"
                value={cashReceived}
                onChange={(e) => setCashReceived(e.target.value)}
              />
              {cashReceived && (
                <p className="text-coastal-orange font-bold text-xl mt-2">Change: {formatCurrency(change)}</p>
              )}
            </div>
          )}

          {(paymentMethod === 'gcash' || paymentMethod === 'maya' || paymentMethod === 'qr') && (
            <div>
              {!qrData ? (
                <button onClick={generateQR} className="btn-secondary w-full flex items-center justify-center gap-2">
                  <QrCode size={18} /> Generate QR Payment
                </button>
              ) : (
                <div className="text-center">
                  <img src={qrData.qrDataUrl} alt="QR" className="mx-auto w-48 h-48 rounded-xl" />
                  <p className="text-sm text-coastal-muted mt-2">Ref: {qrData.ref}</p>
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <input className="input-field flex-1" placeholder="Discount ₱" value={discountInput} onChange={(e) => setDiscountInput(e.target.value)} />
            <button onClick={applyDiscount} className="btn-secondary">Apply</button>
          </div>

          <div className="glass-card p-3 space-y-2">
            <p className="text-sm font-medium">Loyalty</p>
            <div className="flex gap-2">
              <input className="input-field flex-1 text-sm" placeholder="Loyalty code" value={loyaltyCode} onChange={(e) => setLoyaltyCode(e.target.value)} />
              <button onClick={lookupLoyalty} className="btn-secondary text-sm">Lookup</button>
            </div>
            {customer && (
              <p className="text-sm text-green-400">{customer.name} — {customer.points} pts</p>
            )}
            <div className="flex gap-2">
              <input type="number" className="input-field flex-1 text-sm" placeholder="Redeem points" value={redeemPoints || ''} onChange={(e) => setRedeemPoints(parseInt(e.target.value) || 0)} />
              <button onClick={applyRedeem} className="btn-secondary text-sm">Redeem</button>
            </div>
          </div>

          <input className="input-field" type="email" placeholder="Email receipt (optional)" value={receiptEmail} onChange={(e) => setReceiptEmail(e.target.value)} />

          <div className="text-center py-2">
            <p className="text-3xl font-bold text-coastal-orange">{formatCurrency(totals.total)}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setCheckoutOpen(false)} className="btn-secondary py-3">Cancel</button>
            <button onClick={() => completeOrder('completed')} disabled={processing} className="btn-primary py-3 flex items-center justify-center gap-2">
              <CreditCard size={18} /> {processing ? 'Processing...' : 'Complete Order'}
            </button>
          </div>

          {lastOrder && (
            <button onClick={openLastReceipt} className="w-full btn-secondary flex items-center justify-center gap-2 py-2 text-sm">
              <Printer size={16} /> View Last Receipt
            </button>
          )}
        </div>
      </Modal>

      <ReceiptPreviewModal
        open={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        receipt={receiptPreview}
        onPrinted={async () => {
          if (receiptPreview?.id) {
            const { data } = await receipts.get(receiptPreview.id);
            setReceiptPreview(data);
          }
        }}
        allowReprint
      />
    </div>
  );
}
