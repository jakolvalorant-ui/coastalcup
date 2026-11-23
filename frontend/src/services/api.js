import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('cc_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('cc_token');
      localStorage.removeItem('cc_user');
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;

export const auth = {
  login: (data) => api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
  register: (data) => api.post('/auth/register', data),
  updateProfile: (data) => api.put('/auth/profile', data),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data),
};

export const menu = {
  list: () => api.get('/menu'),
  create: (data) => api.post('/menu', data),
  update: (id, data) => api.put(`/menu/${id}`, data),
  delete: (id) => api.delete(`/menu/${id}`),
  upload: (file) => {
    const fd = new FormData();
    fd.append('image', file);
    return api.post('/menu/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
};

export const inventory = {
  list: () => api.get('/inventory'),
  create: (data) => api.post('/inventory', data),
  update: (id, data) => api.put(`/inventory/${id}`, data),
  delete: (id) => api.delete(`/inventory/${id}`),
  upload: (file) => {
    const fd = new FormData();
    fd.append('image', file);
    return api.post('/inventory/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
};

export const orders = {
  list: (params) => api.get('/orders', { params }),
  get: (id) => api.get(`/orders/${id}`),
  create: (data) => api.post('/orders', data),
  syncOffline: (orders) => api.post('/orders/sync-offline', { orders }),
  refund: (id) => api.post(`/orders/${id}/refund`),
  receiptPdf: (id, paperSize) => api.get(`/orders/${id}/receipt/pdf`, { params: { paperSize }, responseType: 'blob' }),
  emailReceipt: (id, email) => api.post(`/orders/${id}/receipt/email`, { email }),
  qrPayment: (data) => api.post('/orders/qr-payment', data),
};

export const receipts = {
  list: (params) => api.get('/receipts', { params }),
  get: (id) => api.get(`/receipts/${id}`),
  getByOrder: (orderId) => api.get(`/receipts/order/${orderId}`),
  settings: () => api.get('/receipts/settings'),
  recordPrint: (id, data) => api.post(`/receipts/${id}/print`, data),
  pdf: (id, paperSize) => api.get(`/receipts/${id}/pdf`, { params: { paperSize }, responseType: 'blob' }),
  reprints: (id) => api.get(`/receipts/${id}/reprints`),
};

export const analytics = {
  dashboard: () => api.get('/analytics/dashboard'),
  exportExcel: (params) => api.get('/analytics/export/excel', { params, responseType: 'blob' }),
  exportPdf: (params) => api.get('/analytics/export/pdf', { params, responseType: 'blob' }),
};

export const users = {
  list: () => api.get('/users'),
  update: (id, data) => api.put(`/users/${id}`, data),
  deactivate: (id) => api.delete(`/users/${id}`),
};

export const loyalty = {
  customers: () => api.get('/loyalty/customers'),
  createCustomer: (data) => api.post('/loyalty/customers', data),
  scan: (code) => api.get(`/loyalty/customers/scan/${code}`),
  qr: (id) => api.get(`/loyalty/customers/${id}/qr`),
  redeemValue: (points) => api.post('/loyalty/redeem-value', { points }),
  settings: () => api.get('/loyalty/settings'),
};

export const notifications = {
  list: () => api.get('/notifications'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
};

export const audit = {
  list: () => api.get('/audit'),
};

export const backup = {
  list: () => api.get('/backup'),
  create: (type) => api.post('/backup/create', { type }),
  exportJson: () => api.get('/backup/export/json'),
  exportCsv: () => api.get('/backup/export/csv'),
  restore: (data) => api.post('/backup/restore', { data }),
};
