-- Receipt storage and reprint audit trail

CREATE TABLE IF NOT EXISTS receipts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  receipt_number TEXT UNIQUE NOT NULL,
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL,
  order_number TEXT NOT NULL,
  cashier_id UUID REFERENCES users(id),
  cashier_name TEXT,
  customer_id UUID REFERENCES customers(id),
  customer_name TEXT,
  store_snapshot JSONB NOT NULL DEFAULT '{}',
  items JSONB NOT NULL DEFAULT '[]',
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount DECIMAL(12,2) DEFAULT 0,
  service_charge DECIMAL(12,2) DEFAULT 0,
  tax_rate DECIMAL(5,2) DEFAULT 0,
  tax_amount DECIMAL(12,2) DEFAULT 0,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  cash_received DECIMAL(12,2),
  change_amount DECIMAL(12,2),
  loyalty_points_earned INTEGER DEFAULT 0,
  loyalty_points_redeemed INTEGER DEFAULT 0,
  qr_code_data TEXT,
  qr_code_data_url TEXT,
  barcode_data TEXT,
  thank_you_message TEXT,
  return_policy TEXT,
  receipt_footer TEXT,
  notes TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'void')),
  print_count INTEGER DEFAULT 0,
  reprint_count INTEGER DEFAULT 0,
  last_printed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS receipt_reprints (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  receipt_id UUID REFERENCES receipts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id),
  user_name TEXT,
  action TEXT NOT NULL CHECK (action IN ('print', 'reprint')),
  paper_size TEXT DEFAULT '80mm',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_receipts_order ON receipts(order_id);
CREATE INDEX IF NOT EXISTS idx_receipts_number ON receipts(receipt_number);
CREATE INDEX IF NOT EXISTS idx_receipts_created ON receipts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_receipt_reprints_receipt ON receipt_reprints(receipt_id);

INSERT INTO system_settings (key, value) VALUES
  ('business_tagline', '"Café & Snack Shop"'),
  ('address', '"123 Coastal Drive, Bay Area, Philippines"'),
  ('phone', '"+63 912 345 6789"'),
  ('email', '"hello@coastalcup.com"'),
  ('logo_url', 'null'),
  ('service_charge_rate', '0'),
  ('tax_rate', '0'),
  ('thank_you_message', '"Thank you for visiting Coastal Cup!"'),
  ('return_policy', '"Returns accepted within 7 days with original receipt. Perishable items are non-refundable."'),
  ('receipt_footer', '"Follow us @coastalcup"')
ON CONFLICT (key) DO NOTHING;

ALTER PUBLICATION supabase_realtime ADD TABLE receipts;
