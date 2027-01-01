-- 003_create_inventory_and_payments.sql
-- Common inventory and payment management tables for all tenant databases

-- 9. inventory (One-to-One with products)
CREATE TABLE IF NOT EXISTS inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL UNIQUE REFERENCES products(id) ON DELETE RESTRICT,
  quantity_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  reserved_quantity INTEGER NOT NULL DEFAULT 0
    CHECK (reserved_quantity >= 0 AND reserved_quantity <= quantity_on_hand),
  warehouse_location VARCHAR(120),
  last_counted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. inventory_movements (reconcilable stock ledger)
CREATE TABLE IF NOT EXISTS inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  movement_type VARCHAR(30) NOT NULL
    CHECK (movement_type IN ('purchase_in', 'sale_out', 'adjustment_in', 'adjustment_out', 'return_in', 'return_out')),
  quantity_change INTEGER NOT NULL CHECK (quantity_change <> 0),
  reference_type VARCHAR(40),
  reference_id UUID,
  notes TEXT,
  movement_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inv_movements_product_id ON inventory_movements (product_id);
CREATE INDEX IF NOT EXISTS idx_inv_movements_movement_date ON inventory_movements (movement_date);
CREATE INDEX IF NOT EXISTS idx_inv_movements_reference ON inventory_movements (reference_type, reference_id);

-- 11. payments
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_number VARCHAR(80) NOT NULL UNIQUE,
  payment_direction VARCHAR(20) NOT NULL
    CHECK (payment_direction IN ('inbound', 'outbound')),
  customer_id UUID REFERENCES customers(id) ON DELETE RESTRICT,
  supplier_id UUID REFERENCES suppliers(id) ON DELETE RESTRICT,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  payment_method VARCHAR(40) NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'bank_transfer', 'cheque', 'mobile_wallet', 'card')),
  reference_number VARCHAR(120),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_payments_party CHECK (
    (payment_direction = 'inbound' AND customer_id IS NOT NULL AND supplier_id IS NULL) OR
    (payment_direction = 'outbound' AND supplier_id IS NOT NULL AND customer_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_payments_customer_id ON payments (customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_supplier_id ON payments (supplier_id);
CREATE INDEX IF NOT EXISTS idx_payments_payment_date ON payments (payment_date);

-- 12. payment_allocations
CREATE TABLE IF NOT EXISTS payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  sale_id UUID REFERENCES sales(id) ON DELETE RESTRICT,
  purchase_id UUID REFERENCES purchases(id) ON DELETE RESTRICT,
  allocated_amount NUMERIC(14, 2) NOT NULL CHECK (allocated_amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_payment_allocations_target CHECK (
    (sale_id IS NOT NULL AND purchase_id IS NULL) OR
    (purchase_id IS NOT NULL AND sale_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment_id ON payment_allocations (payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_sale_id ON payment_allocations (sale_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_purchase_id ON payment_allocations (purchase_id);
