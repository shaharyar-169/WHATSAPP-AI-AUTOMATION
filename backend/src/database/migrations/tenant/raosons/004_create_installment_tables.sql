-- 004_create_installment_tables.sql
-- RAOSONS-specific installment management tables (tenant_raosons only)

-- 1. installment_plans
CREATE TABLE IF NOT EXISTS installment_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_code VARCHAR(50) NOT NULL UNIQUE,
  plan_name VARCHAR(150) NOT NULL UNIQUE,
  frequency VARCHAR(20) NOT NULL DEFAULT 'monthly'
    CHECK (frequency IN ('weekly', 'biweekly', 'monthly')),
  duration_count INTEGER NOT NULL CHECK (duration_count > 0),
  min_down_payment_percent NUMERIC(5, 2) NOT NULL DEFAULT 0
    CHECK (min_down_payment_percent >= 0 AND min_down_payment_percent <= 100),
  markup_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (markup_percent >= 0),
  late_fee_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (late_fee_amount >= 0),
  status VARCHAR(30) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. installment_contracts
CREATE TABLE IF NOT EXISTS installment_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_number VARCHAR(80) NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  sale_id UUID NOT NULL UNIQUE REFERENCES sales(id) ON DELETE RESTRICT,
  plan_id UUID REFERENCES installment_plans(id) ON DELETE RESTRICT,
  contract_date DATE NOT NULL DEFAULT CURRENT_DATE,
  start_date DATE NOT NULL,
  total_invoice_amount NUMERIC(14, 2) NOT NULL CHECK (total_invoice_amount > 0),
  down_payment_amount NUMERIC(14, 2) NOT NULL DEFAULT 0
    CHECK (down_payment_amount >= 0 AND down_payment_amount <= total_invoice_amount),
  financed_amount NUMERIC(14, 2) NOT NULL CHECK (financed_amount >= 0),
  frequency VARCHAR(20) NOT NULL DEFAULT 'monthly'
    CHECK (frequency IN ('weekly', 'biweekly', 'monthly')),
  duration_count INTEGER NOT NULL CHECK (duration_count > 0),
  status VARCHAR(30) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'defaulted', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_contract_amounts CHECK (down_payment_amount + financed_amount = total_invoice_amount)
);

CREATE INDEX IF NOT EXISTS idx_inst_contracts_customer_id ON installment_contracts (customer_id);
CREATE INDEX IF NOT EXISTS idx_inst_contracts_status ON installment_contracts (status);
CREATE INDEX IF NOT EXISTS idx_inst_contracts_contract_date ON installment_contracts (contract_date);

-- 3. installment_schedule
CREATE TABLE IF NOT EXISTS installment_schedule (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES installment_contracts(id) ON DELETE RESTRICT,
  installment_number INTEGER NOT NULL CHECK (installment_number > 0),
  due_date DATE NOT NULL,
  due_amount NUMERIC(14, 2) NOT NULL CHECK (due_amount > 0),
  status VARCHAR(30) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'partially_paid', 'paid', 'overdue', 'waived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_installment_schedule_contract_num UNIQUE (contract_id, installment_number)
);

CREATE INDEX IF NOT EXISTS idx_inst_schedule_contract_id ON installment_schedule (contract_id);
CREATE INDEX IF NOT EXISTS idx_inst_schedule_due_date ON installment_schedule (due_date);
CREATE INDEX IF NOT EXISTS idx_inst_schedule_status ON installment_schedule (status);

-- 4. installment_payments
CREATE TABLE IF NOT EXISTS installment_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID NOT NULL REFERENCES installment_schedule(id) ON DELETE RESTRICT,
  payment_id UUID REFERENCES payments(id) ON DELETE RESTRICT,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  paid_amount NUMERIC(14, 2) NOT NULL CHECK (paid_amount > 0),
  payment_method VARCHAR(40) NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'bank_transfer', 'cheque', 'mobile_wallet', 'card')),
  receipt_number VARCHAR(80) UNIQUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inst_payments_schedule_id ON installment_payments (schedule_id);
CREATE INDEX IF NOT EXISTS idx_inst_payments_payment_id ON installment_payments (payment_id);
CREATE INDEX IF NOT EXISTS idx_inst_payments_payment_date ON installment_payments (payment_date);
