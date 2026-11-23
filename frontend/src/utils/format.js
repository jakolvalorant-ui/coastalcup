export const formatCurrency = (amount) =>
  `₱${Number(amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const formatDate = (date) =>
  new Date(date).toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export const formatDateShort = (date) =>
  new Date(date).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });

export const CATEGORIES = ['Premium Coffee', 'Non-Coffee', 'Rice Meals', 'Snacks'];

export const PAYMENT_METHODS = [
  { id: 'cash', label: 'Cash', icon: '💵' },
  { id: 'gcash', label: 'GCash', icon: '📱' },
  { id: 'maya', label: 'Maya', icon: '💳' },
  { id: 'card', label: 'Card', icon: '💳' },
  { id: 'qr', label: 'QR Pay', icon: '📲' },
];
