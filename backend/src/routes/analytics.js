import { Router } from 'express';
import ExcelJS from 'exceljs';
import { authenticate, requireRole } from '../middleware/auth.js';
import { dbSelect } from '../services/db.js';
import { buildReceiptPdf } from '../services/email.js';

const router = Router();

function filterCompleted(orders) {
  return (orders || []).filter((o) => o.status === 'completed');
}

function groupByDate(orders, granularity) {
  const groups = {};
  for (const o of orders) {
    const d = new Date(o.created_at);
    let key;
    if (granularity === 'day') key = d.toISOString().slice(0, 10);
    else if (granularity === 'week') {
      const start = new Date(d);
      start.setDate(d.getDate() - d.getDay());
      key = start.toISOString().slice(0, 10);
    } else key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!groups[key]) groups[key] = { date: key, sales: 0, revenue: 0, orders: 0 };
    groups[key].sales += 1;
    groups[key].revenue += Number(o.total);
    groups[key].orders += 1;
  }
  return Object.values(groups).sort((a, b) => a.date.localeCompare(b.date));
}

router.get('/dashboard', authenticate, requireRole('admin'), async (req, res) => {
  const { data: orders } = await dbSelect('orders');
  const { data: inventory } = await dbSelect('inventory_items');
  const { data: menuItems } = await dbSelect('menu_items');
  const { data: orderItems } = await dbSelect('order_items');
  const { data: users } = await dbSelect('users');

  const completed = filterCompleted(orders);
  const totalRevenue = completed.reduce((s, o) => s + Number(o.total), 0);
  const totalOrders = completed.length;
  const pendingOrders = (orders || []).filter((o) => o.status === 'pending').length;
  const lowStock = (inventory || []).filter((i) => i.status === 'low_stock' || i.status === 'out_of_stock');

  const productSales = {};
  for (const item of orderItems || []) {
    const order = completed.find((o) => o.id === item.order_id);
    if (!order) continue;
    const key = item.name;
    if (!productSales[key]) productSales[key] = { name: key, quantity: 0, revenue: 0 };
    productSales[key].quantity += item.quantity;
    productSales[key].revenue += Number(item.subtotal);
  }
  const bestSellers = Object.values(productSales)
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);
  const topProduct = bestSellers[0]?.name || null;

  const cashierPerf = {};
  for (const o of completed) {
    const name = users?.find((u) => u.id === o.cashier_id)?.username || 'Unknown';
    if (!cashierPerf[name]) cashierPerf[name] = { cashier: name, orders: 0, revenue: 0 };
    cashierPerf[name].orders += 1;
    cashierPerf[name].revenue += Number(o.total);
  }

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const todayOrders = completed.filter((o) => o.created_at?.startsWith(todayStr));

  res.json({
    totalSales: totalOrders,
    revenue: totalRevenue,
    orders: totalOrders,
    todayRevenue: todayOrders.reduce((s, o) => s + Number(o.total), 0),
    todayOrders: todayOrders.length,
    pendingOrders,
    inventoryAlerts: lowStock.length,
    lowStockItems: lowStock,
    bestSeller: topProduct || 'None',
    bestSellers,
    dailySales: groupByDate(completed, 'day').slice(-14),
    weeklySales: groupByDate(completed, 'week').slice(-8),
    monthlyRevenue: groupByDate(completed, 'month').slice(-12),
    productPerformance: Object.values(productSales).sort((a, b) => b.revenue - a.revenue).slice(0, 10),
    cashierPerformance: Object.values(cashierPerf),
    recentOrders: completed
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 10)
      .map((o) => ({
        ...o,
        cashier_name: users?.find((u) => u.id === o.cashier_id)?.username,
      })),
    inventoryStatus: inventory || [],
    menuCount: (menuItems || []).length,
  });
});

router.get('/export/excel', authenticate, requireRole('admin'), async (req, res) => {
  const { from, to } = req.query;
  let { data: orders } = await dbSelect('orders');
  orders = filterCompleted(orders || []);
  if (from) orders = orders.filter((o) => new Date(o.created_at) >= new Date(from));
  if (to) orders = orders.filter((o) => new Date(o.created_at) <= new Date(to));

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sales Report');
  ws.columns = [
    { header: 'Order #', key: 'order_number', width: 15 },
    { header: 'Date', key: 'created_at', width: 22 },
    { header: 'Subtotal', key: 'subtotal', width: 12 },
    { header: 'Discount', key: 'discount', width: 12 },
    { header: 'Total', key: 'total', width: 12 },
    { header: 'Payment', key: 'payment_method', width: 15 },
    { header: 'Status', key: 'status', width: 12 },
  ];
  orders.forEach((o) => ws.addRow(o));
  ws.getRow(1).font = { bold: true };

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=coastal-cup-sales.xlsx');
  await wb.xlsx.write(res);
});

router.get('/export/pdf', authenticate, requireRole('admin'), async (req, res) => {
  const { data: orders } = await dbSelect('orders');
  const completed = filterCompleted(orders);
  const total = completed.reduce((s, o) => s + Number(o.total), 0);

  const PDFDocument = (await import('pdfkit')).default;
  const doc = new PDFDocument({ margin: 50 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=coastal-cup-report.pdf');
  doc.pipe(res);
  doc.fontSize(18).text('Coastal Cup - Sales Report');
  doc.fontSize(10).text(`Generated: ${new Date().toLocaleString()}`);
  doc.moveDown();
  doc.text(`Total Orders: ${completed.length}`);
  doc.text(`Total Revenue: ₱${total.toFixed(2)}`);
  doc.moveDown();
  doc.text('Recent Orders:');
  completed.slice(0, 50).forEach((o) => {
    doc.text(`${o.order_number} — ₱${Number(o.total).toFixed(2)} — ${new Date(o.created_at).toLocaleDateString()}`);
  });
  doc.end();
});

export default router;
