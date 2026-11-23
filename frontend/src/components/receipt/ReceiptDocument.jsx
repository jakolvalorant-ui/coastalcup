function generateBarcodeBars(text) {
  const bars = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bars.push((code >> 3) & 1, (code >> 2) & 1, (code >> 1) & 1, code & 1);
  }
  return bars;
}

export function BarcodeSvg({ value, height = 40 }) {
  const bars = generateBarcodeBars(value || '');
  const barWidth = 2;
  const gap = 0.5;
  const width = bars.length * (barWidth + gap) + 20;

  return (
    <svg width={width} height={height + 16} className="mx-auto block">
      {bars.map((bit, i) =>
        bit ? (
          <rect
            key={i}
            x={10 + i * (barWidth + gap)}
            y={0}
            width={barWidth}
            height={height}
            fill="#000"
          />
        ) : null
      )}
      <text x={width / 2} y={height + 12} textAnchor="middle" fontSize="9" fill="#000" fontFamily="monospace">
        {value}
      </text>
    </svg>
  );
}

export default function ReceiptDocument({ receipt, paperSize = '80mm', className = '' }) {
  if (!receipt) return null;

  const store = receipt.store_snapshot || {};
  const currency = store.currency === 'PHP' ? '₱' : `${store.currency || '₱'} `;
  const fmt = (n) => `${currency}${Number(n || 0).toFixed(2)}`;

  const widthClass = {
    '58mm': 'receipt-58mm',
    '80mm': 'receipt-80mm',
    a4: 'receipt-a4',
  }[paperSize] || 'receipt-80mm';

  return (
    <div className={`receipt-document ${widthClass} ${className}`}>
      <div className="receipt-header">
        {store.logo_url && (
          <img src={store.logo_url} alt="" className="receipt-logo mx-auto mb-2" />
        )}
        <h1 className="receipt-store-name">{store.business_name || 'Coastal Cup'}</h1>
        {store.business_tagline && <p className="receipt-tagline">{store.business_tagline}</p>}
        {store.address && <p className="receipt-meta">{store.address}</p>}
        {store.phone && <p className="receipt-meta">Tel: {store.phone}</p>}
        {store.email && <p className="receipt-meta">{store.email}</p>}
      </div>

      <div className="receipt-divider" />

      <div className="receipt-info">
        <div className="receipt-row"><span>Receipt #</span><span>{receipt.receipt_number}</span></div>
        <div className="receipt-row"><span>Order #</span><span>{receipt.order_number}</span></div>
        <div className="receipt-row"><span>Txn ID</span><span className="font-mono text-xs">{receipt.transaction_id?.slice(0, 13)}…</span></div>
        <div className="receipt-row"><span>Date</span><span>{new Date(receipt.created_at).toLocaleString('en-PH')}</span></div>
        <div className="receipt-row"><span>Cashier</span><span>{receipt.cashier_name}</span></div>
        {receipt.customer_name && (
          <div className="receipt-row"><span>Customer</span><span>{receipt.customer_name}</span></div>
        )}
      </div>

      <div className="receipt-divider" />

      <div className="receipt-items">
        {(receipt.items || []).map((item, idx) => (
          <div key={idx} className="receipt-item">
            <div className="receipt-item-header">
              <span>{item.quantity}x {item.name}{item.temperature ? ` (${item.temperature})` : ''}</span>
              <span>{fmt(item.subtotal)}</span>
            </div>
            <div className="receipt-item-meta">
              <span>{item.category || 'General'}</span>
              <span>@ {fmt(item.unit_price)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="receipt-divider" />

      <div className="receipt-totals">
        <div className="receipt-row"><span>Subtotal</span><span>{fmt(receipt.subtotal)}</span></div>
        {receipt.discount > 0 && (
          <div className="receipt-row receipt-discount"><span>Discount</span><span>-{fmt(receipt.discount)}</span></div>
        )}
        {receipt.service_charge > 0 && (
          <div className="receipt-row"><span>Service Charge</span><span>{fmt(receipt.service_charge)}</span></div>
        )}
        {receipt.tax_amount > 0 && (
          <div className="receipt-row"><span>Tax ({receipt.tax_rate}%)</span><span>{fmt(receipt.tax_amount)}</span></div>
        )}
        <div className="receipt-row receipt-total"><span>TOTAL</span><span>{fmt(receipt.total)}</span></div>
        <div className="receipt-row"><span>Payment</span><span className="capitalize">{receipt.payment_method}</span></div>
        {receipt.cash_received != null && (
          <>
            <div className="receipt-row"><span>Amount Paid</span><span>{fmt(receipt.cash_received)}</span></div>
            <div className="receipt-row"><span>Change</span><span>{fmt(receipt.change_amount)}</span></div>
          </>
        )}
        {receipt.loyalty_points_earned > 0 && (
          <div className="receipt-row"><span>Points Earned</span><span>+{receipt.loyalty_points_earned}</span></div>
        )}
      </div>

      <div className="receipt-divider" />

      <div className="receipt-codes">
        {receipt.qr_code_data_url && (
          <img src={receipt.qr_code_data_url} alt="QR Code" className="receipt-qr mx-auto" />
        )}
        <BarcodeSvg value={receipt.barcode_data || receipt.receipt_number} />
      </div>

      <div className="receipt-footer">
        <p className="receipt-thanks">{receipt.thank_you_message}</p>
        {receipt.return_policy && <p className="receipt-policy">{receipt.return_policy}</p>}
        {receipt.receipt_footer && <p className="receipt-footer-note">{receipt.receipt_footer}</p>}
      </div>
    </div>
  );
}
