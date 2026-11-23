import nodemailer from 'nodemailer';
import PDFDocument from 'pdfkit';
import { config } from '../config/index.js';

let transporter = null;

function getTransporter() {
  if (!config.smtp.host || !config.smtp.user) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: false,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

const PAPER_WIDTHS = { '58mm': 164, '80mm': 226, a4: 595 };

function drawDivider(doc) {
  doc.fontSize(8).text('─'.repeat(32), { align: 'center' });
}

function drawBarcode(doc, text, x, y, width) {
  const barWidth = 1.2;
  let cx = x;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const pattern = [(code >> 3) & 1, (code >> 2) & 1, (code >> 1) & 1, code & 1];
    for (const bit of pattern) {
      if (bit) doc.rect(cx, y, barWidth, 24).fill('#000');
      cx += barWidth + 0.3;
    }
    cx += 1;
  }
  doc.fillColor('#000').fontSize(7).text(text, x, y + 26, { width, align: 'center' });
}

export function buildReceiptPdfFromData(receipt, paperSize = '80mm') {
  return new Promise((resolve, reject) => {
    const width = PAPER_WIDTHS[paperSize] || PAPER_WIDTHS['80mm'];
    const margin = paperSize === 'a4' ? 50 : 12;
    const chunks = [];
    const doc = new PDFDocument({ margin, size: paperSize === 'a4' ? 'A4' : [width, 800] });
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const store = receipt.store_snapshot || {};
    const currency = store.currency === 'PHP' ? '₱' : `${store.currency || '₱'} `;

    doc.fontSize(paperSize === 'a4' ? 18 : 14).text(store.business_name || 'Coastal Cup', { align: 'center' });
    if (store.business_tagline) {
      doc.fontSize(8).text(store.business_tagline, { align: 'center' });
    }
    doc.moveDown(0.3);
    doc.fontSize(7);
    if (store.address) doc.text(store.address, { align: 'center' });
    if (store.phone) doc.text(`Tel: ${store.phone}`, { align: 'center' });
    if (store.email) doc.text(store.email, { align: 'center' });
    doc.moveDown(0.5);

    drawDivider(doc);
    doc.fontSize(8);
    doc.text(`Receipt: ${receipt.receipt_number}`);
    doc.text(`Order: ${receipt.order_number}`);
    doc.text(`Txn ID: ${receipt.transaction_id?.slice(0, 8)}...`);
    doc.text(`Date: ${new Date(receipt.created_at).toLocaleString('en-PH')}`);
    doc.text(`Cashier: ${receipt.cashier_name || 'N/A'}`);
    if (receipt.customer_name) doc.text(`Customer: ${receipt.customer_name}`);
    doc.moveDown(0.3);
    drawDivider(doc);

    (receipt.items || []).forEach((item) => {
      const temp = item.temperature ? ` (${item.temperature})` : '';
      doc.fontSize(8).text(`${item.quantity}x ${item.name}${temp}`);
      doc.fontSize(7).fillColor('#666').text(`   ${item.category || 'General'}`);
      doc.fillColor('#000').fontSize(8).text(`   ${currency}${Number(item.subtotal).toFixed(2)}`, { align: 'right' });
    });

    doc.moveDown(0.3);
    drawDivider(doc);
    doc.fontSize(8);
    doc.text(`Subtotal: ${currency}${Number(receipt.subtotal).toFixed(2)}`);
    if (receipt.discount > 0) doc.text(`Discount: -${currency}${Number(receipt.discount).toFixed(2)}`);
    if (receipt.service_charge > 0) doc.text(`Service Charge: ${currency}${Number(receipt.service_charge).toFixed(2)}`);
    if (receipt.tax_amount > 0) doc.text(`Tax (${receipt.tax_rate}%): ${currency}${Number(receipt.tax_amount).toFixed(2)}`);
    doc.fontSize(10).text(`TOTAL: ${currency}${Number(receipt.total).toFixed(2)}`, { underline: true });
    doc.fontSize(8);
    doc.text(`Payment: ${receipt.payment_method}`);
    if (receipt.cash_received != null) {
      doc.text(`Paid: ${currency}${Number(receipt.cash_received).toFixed(2)}`);
      doc.text(`Change: ${currency}${Number(receipt.change_amount || 0).toFixed(2)}`);
    }
    if (receipt.loyalty_points_earned > 0) {
      doc.text(`Points Earned: +${receipt.loyalty_points_earned}`);
    }

    doc.moveDown(0.5);
    if (receipt.qr_code_data_url) {
      try {
        const base64 = receipt.qr_code_data_url.split(',')[1];
        doc.image(Buffer.from(base64, 'base64'), (width - margin * 2) / 2 - 40 + margin, doc.y, { width: 80 });
        doc.moveDown(5);
      } catch { /* skip qr */ }
    }

    const barcodeText = receipt.barcode_data || receipt.receipt_number;
    drawBarcode(doc, barcodeText, margin + 10, doc.y, width - margin * 2 - 20);
    doc.moveDown(3);

    doc.fontSize(8).text(receipt.thank_you_message || 'Thank you!', { align: 'center' });
    doc.moveDown(0.3);
    doc.fontSize(6).fillColor('#666').text(receipt.return_policy || '', { align: 'center' });
    if (receipt.receipt_footer) {
      doc.moveDown(0.3).text(receipt.receipt_footer, { align: 'center' });
    }
    doc.end();
  });
}

export function buildReceiptPdf(order, items) {
  const receipt = {
    receipt_number: order.receipt_number || order.order_number,
    order_number: order.order_number,
    transaction_id: order.id,
    created_at: order.created_at,
    cashier_name: order.cashier_name,
    customer_name: order.customer_name,
    store_snapshot: {
      business_name: 'Coastal Cup',
      business_tagline: 'Café & Snack Shop',
    },
    items: (items || []).map((i) => ({
      name: i.name,
      category: i.category || 'General',
      quantity: i.quantity,
      unit_price: i.unit_price,
      subtotal: i.subtotal,
      temperature: i.temperature,
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    service_charge: 0,
    tax_rate: 0,
    tax_amount: 0,
    total: order.total,
    payment_method: order.payment_method,
    cash_received: order.cash_received,
    change_amount: order.change_amount,
    loyalty_points_earned: order.loyalty_points_earned,
    barcode_data: order.order_number,
    thank_you_message: 'Thank you for visiting Coastal Cup!',
    return_policy: 'Returns accepted within 7 days with original receipt.',
  };
  return buildReceiptPdfFromData(receipt);
}

export async function sendReceiptEmail({ to, order, items, receipt }) {
  const transport = getTransporter();
  if (!transport) {
    return { sent: false, reason: 'SMTP not configured' };
  }
  const pdf = receipt
    ? await buildReceiptPdfFromData(receipt)
    : await buildReceiptPdf(order, items);
  const businessName = receipt?.store_snapshot?.business_name || 'Coastal Cup';
  await transport.sendMail({
    from: config.smtp.from,
    to,
    subject: `${businessName} Receipt - ${receipt?.receipt_number || order.order_number}`,
    html: `
      <div style="font-family: Georgia, serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #1a1410; color: #f5e6d3;">
        <h1 style="color: #e67e22; margin: 0;">${businessName}</h1>
        <p style="color: #a89078;">Thank you for your order!</p>
        <p>Order <strong>${order.order_number}</strong> — ₱${Number(order.total).toFixed(2)}</p>
        <p>Your receipt is attached as PDF.</p>
      </div>
    `,
    attachments: [{ filename: `receipt-${receipt?.receipt_number || order.order_number}.pdf`, content: pdf }],
  });
  return { sent: true };
}

export async function sendPasswordResetEmail({ to, resetUrl }) {
  const transport = getTransporter();
  if (!transport) {
    return { sent: false, reason: 'SMTP not configured' };
  }
  await transport.sendMail({
    from: config.smtp.from,
    to,
    subject: 'Coastal Cup — Reset Your Password',
    html: `
      <div style="font-family: Georgia, serif; max-width: 480px; margin: 0 auto; padding: 32px; background: #1a1410; color: #f5e6d3; border-radius: 12px;">
        <h1 style="color: #e67e22; margin: 0 0 8px;">Coastal Cup</h1>
        <p style="color: #a89078;">Password Reset Request</p>
        <p>We received a request to reset your account password. Click the button below — link expires in 1 hour.</p>
        <a href="${resetUrl}" style="display: inline-block; margin: 24px 0; padding: 14px 28px; background: #e67e22; color: #fff; text-decoration: none; border-radius: 8px; font-weight: bold;">Reset Password</a>
        <p style="font-size: 12px; color: #6b5d4f;">If you didn't request this, ignore this email.</p>
        <p style="font-size: 11px; color: #6b5d4f; word-break: break-all;">${resetUrl}</p>
      </div>
    `,
  });
  return { sent: true };
}
