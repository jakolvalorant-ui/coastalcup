import { dbSelect, dbSelectOne, dbUpdate, dbInsert } from './db.js';
import { createNotification } from './audit.js';

export async function processRefund(orderId, userId) {
  const { data: order } = await dbSelectOne('orders', { id: orderId });
  if (!order) throw new Error('Order not found');
  if (order.status === 'refunded') throw new Error('Order already refunded');
  if (order.status !== 'completed') throw new Error('Only completed orders can be refunded');

  const { data: items } = await dbSelect('order_items', { eq: { order_id: orderId } });

  for (const item of items || []) {
    if (!item.menu_item_id) continue;
    const { data: menuRows } = await dbSelect('menu_items', { eq: { id: item.menu_item_id } });
    const menu = menuRows?.[0];
    if (menu) {
      await dbUpdate('menu_items', menu.id, {
        stock_count: (menu.stock_count || 0) + item.quantity,
      });
      if (menu.inventory_item_id) {
        const { data: invRows } = await dbSelect('inventory_items', { eq: { id: menu.inventory_item_id } });
        const inv = invRows?.[0];
        if (inv) {
          const qty = Number(inv.quantity) + item.quantity;
          const threshold = Number(inv.low_stock_threshold) || 10;
          let invStatus = 'in_stock';
          if (qty <= 0) invStatus = 'out_of_stock';
          else if (qty <= threshold) invStatus = 'low_stock';
          await dbUpdate('inventory_items', inv.id, {
            quantity: qty,
            status: invStatus,
            last_updated: new Date().toISOString(),
          });
        }
      }
    }
  }

  if (order.customer_id) {
    const { data: custRows } = await dbSelect('customers', { eq: { id: order.customer_id } });
    const customer = custRows?.[0];
    if (customer) {
      const netPoints = (order.loyalty_points_earned || 0) - (order.loyalty_points_redeemed || 0);
      await dbUpdate('customers', customer.id, {
        points: Math.max(0, (customer.points || 0) - netPoints),
        total_spent: Math.max(0, Number(customer.total_spent || 0) - Number(order.total)),
      });
      if (order.loyalty_points_earned > 0) {
        await dbInsert('loyalty_transactions', {
          customer_id: customer.id,
          order_id: orderId,
          type: 'adjust',
          points: -order.loyalty_points_earned,
          description: `Refund reversal — order ${order.order_number}`,
        });
      }
      if (order.loyalty_points_redeemed > 0) {
        await dbInsert('loyalty_transactions', {
          customer_id: customer.id,
          order_id: orderId,
          type: 'adjust',
          points: order.loyalty_points_redeemed,
          description: `Points restored — refund ${order.order_number}`,
        });
      }
    }
  }

  const { data: updated } = await dbUpdate('orders', orderId, {
    status: 'refunded',
    updated_at: new Date().toISOString(),
  });

  await createNotification({
    userId: null,
    type: 'refund',
    title: 'Order Refunded',
    message: `Order ${order.order_number} — ₱${Number(order.total).toFixed(2)} refunded`,
    metadata: { order_id: orderId },
  });

  return updated;
}
