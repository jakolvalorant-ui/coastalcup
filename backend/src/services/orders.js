import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/index.js';
import { dbInsert, dbSelect, dbUpdate, dbRaw, useLocal } from './db.js';
import { mutateStore } from '../utils/localStore.js';
import { createNotification } from './audit.js';

function nextOrderNumber(store) {
  if (useLocal()) {
    store._orderCounter = (store._orderCounter || 0) + 1;
    const num = String(store._orderCounter).padStart(6, '0');
    return `CC-${num}`;
  }
  return `CC-${Date.now().toString(36).toUpperCase()}`;
}

export async function processOrder({
  cashierId,
  items,
  discount = 0,
  paymentMethod,
  cashReceived,
  customerId,
  loyaltyPointsRedeemed = 0,
  notes,
  status = 'completed',
  qrPaymentRef,
  receiptEmail,
  isOfflineSync = false,
}) {
  const subtotal = items.reduce((s, i) => s + Number(i.subtotal), 0);
  const discountAmt = Math.min(Number(discount) || 0, subtotal);
  const total = Math.round((subtotal - discountAmt) * 100) / 100;
  const changeAmount =
    paymentMethod === 'cash' && cashReceived != null
      ? Math.max(0, Math.round((Number(cashReceived) - total) * 100) / 100)
      : 0;

  let orderNumber;
  if (useLocal()) {
    orderNumber = mutateStore((store) => {
      const num = nextOrderNumber(store);
      return num;
    });
  } else {
    orderNumber = nextOrderNumber();
  }

  const pointsEarned =
    customerId && status === 'completed'
      ? Math.floor(total * config.loyaltyPointsPerPeso)
      : 0;

  const { data: order, error } = await dbInsert('orders', {
    order_number: orderNumber,
    cashier_id: cashierId,
    customer_id: customerId || null,
    subtotal,
    discount: discountAmt,
    total,
    payment_method: paymentMethod,
    cash_received: cashReceived != null ? Number(cashReceived) : null,
    change_amount: changeAmount,
    loyalty_points_earned: pointsEarned,
    loyalty_points_redeemed: loyaltyPointsRedeemed,
    status,
    notes: notes || null,
    qr_payment_ref: qrPaymentRef || null,
    receipt_email: receiptEmail || null,
    is_offline_sync: isOfflineSync,
  });

  if (error) throw new Error(error.message || 'Failed to create order');

  for (const item of items) {
    await dbInsert('order_items', {
      order_id: order.id,
      menu_item_id: item.menu_item_id,
      name: item.name,
      quantity: item.quantity,
      unit_price: item.unit_price,
      temperature: item.temperature || null,
      notes: item.notes || null,
      subtotal: item.subtotal,
    });

    if (status === 'completed' && item.menu_item_id) {
      const { data: menuItems } = await dbSelect('menu_items', { eq: { id: item.menu_item_id } });
      const menu = menuItems?.[0];
      if (menu) {
        const newStock = Math.max(0, (menu.stock_count || 0) - item.quantity);
        await dbUpdate('menu_items', menu.id, { stock_count: newStock });
        if (menu.inventory_item_id) {
          const { data: invItems } = await dbSelect('inventory_items', { eq: { id: menu.inventory_item_id } });
          const inv = invItems?.[0];
          if (inv) {
            const qty = Math.max(0, Number(inv.quantity) - item.quantity);
            const threshold = Number(inv.low_stock_threshold) || 10;
            let invStatus = 'in_stock';
            if (qty <= 0) invStatus = 'out_of_stock';
            else if (qty <= threshold) invStatus = 'low_stock';
            await dbUpdate('inventory_items', inv.id, {
              quantity: qty,
              status: invStatus,
              last_updated: new Date().toISOString(),
            });
            if (invStatus !== 'in_stock') {
              await createNotification({
                userId: null,
                type: 'inventory_alert',
                title: 'Low Stock Alert',
                message: `${inv.name} is ${invStatus.replace('_', ' ')} (${qty} ${inv.unit || 'pcs'} left)`,
                metadata: { inventory_id: inv.id },
              });
            }
          }
        }
      }
    }
  }

  if (customerId && status === 'completed') {
    const { data: customers } = await dbSelect('customers', { eq: { id: customerId } });
    const customer = customers?.[0];
    if (customer) {
      const netPoints = pointsEarned - loyaltyPointsRedeemed;
      await dbUpdate('customers', customerId, {
        points: Math.max(0, (customer.points || 0) + netPoints),
        total_spent: Number(customer.total_spent || 0) + total,
      });
      if (pointsEarned > 0) {
        await dbInsert('loyalty_transactions', {
          customer_id: customerId,
          order_id: order.id,
          type: 'earn',
          points: pointsEarned,
          description: `Earned from order ${orderNumber}`,
        });
      }
      if (loyaltyPointsRedeemed > 0) {
        await dbInsert('loyalty_transactions', {
          customer_id: customerId,
          order_id: order.id,
          type: 'redeem',
          points: -loyaltyPointsRedeemed,
          description: `Redeemed on order ${orderNumber}`,
        });
      }
    }
  }

  if (status === 'completed') {
    await createNotification({
      userId: null,
      type: 'new_order',
      title: 'New Order',
      message: `Order ${orderNumber} — ₱${total.toFixed(2)}`,
      metadata: { order_id: order.id },
    });
  }

  return order;
}
