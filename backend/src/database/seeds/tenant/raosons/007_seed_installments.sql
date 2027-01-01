-- 007_seed_installments.sql
-- RAOSONS-specific installment plans, contracts, schedules, and payments (tenant_raosons only)

-- 1. 5 Installment Plans
INSERT INTO installment_plans (
  plan_code, plan_name, frequency, duration_count,
  min_down_payment_percent, markup_percent, late_fee_amount, status
)
VALUES
  ('PLAN-3M', '3 Months Easy Plan', 'monthly', 3, 25.00, 5.00, 500.00, 'active'),
  ('PLAN-6M', '6 Months Standard Plan', 'monthly', 6, 20.00, 10.00, 750.00, 'active'),
  ('PLAN-9M', '9 Months Flex Plan', 'monthly', 9, 20.00, 14.00, 1000.00, 'active'),
  ('PLAN-12M', '12 Months Extended Plan', 'monthly', 12, 15.00, 18.00, 1200.00, 'active'),
  ('PLAN-4W', '4 Weeks Express Plan', 'weekly', 4, 30.00, 3.00, 300.00, 'active')
ON CONFLICT (plan_code) DO NOTHING;

-- 2. 10 Installment Contracts (linked to INV-2026-0001 through INV-2026-0010)
INSERT INTO installment_contracts (
  contract_number, customer_id, sale_id, plan_id, contract_date, start_date,
  total_invoice_amount, down_payment_amount, financed_amount,
  frequency, duration_count, status, notes
)
SELECT
  v.contract_number,
  s.customer_id,
  s.id,
  p.id,
  v.contract_date::date,
  v.start_date::date,
  v.total_amount,
  v.down_payment,
  v.financed_amount,
  v.frequency,
  v.duration_count,
  v.status,
  v.notes
FROM (
  VALUES
    ('CONT-2026-001', 'INV-2026-0001', 'PLAN-3M', '2026-07-05', '2026-08-05', 128000.00, 38000.00, 90000.00, 'monthly', 3, 'completed', 'Scenario 1: Fully paid 3-month contract'),
    ('CONT-2026-002', 'INV-2026-0002', 'PLAN-6M', '2026-10-10', '2026-11-10', 122000.00, 32000.00, 90000.00, 'monthly', 6, 'active', 'Scenario 2: Active contract with upcoming installments'),
    ('CONT-2026-003', 'INV-2026-0003', 'PLAN-6M', '2026-10-18', '2026-11-18', 96000.00, 24000.00, 72000.00, 'monthly', 6, 'active', 'Scenario 3: Partially paid December installment'),
    ('CONT-2026-004', 'INV-2026-0004', 'PLAN-6M', '2026-09-15', '2026-10-15', 165000.00, 45000.00, 120000.00, 'monthly', 6, 'active', 'Scenario 4: Overdue from last month (Nov 2026)'),
    ('CONT-2026-005', 'INV-2026-0005', 'PLAN-6M', '2026-09-10', '2026-10-10', 158000.00, 38000.00, 120000.00, 'monthly', 6, 'active', 'Scenario 5: Multiple overdue installments (2+ months)'),
    ('CONT-2026-006', 'INV-2026-0006', 'PLAN-6M', '2026-08-15', '2026-09-15', 124000.00, 34000.00, 90000.00, 'monthly', 6, 'active', 'Scenario 5b: Overdue by 3 months (Sep 2026)'),
    ('CONT-2026-007', 'INV-2026-0007', 'PLAN-6M', '2026-06-20', '2026-07-20', 87500.00, 27500.00, 60000.00, 'monthly', 6, 'active', 'Scenario 6: Overdue > 3 months (Jul 2026)'),
    ('CONT-2026-008', 'INV-2026-0008', 'PLAN-6M', '2026-07-05', '2026-08-05', 79000.00, 19000.00, 60000.00, 'monthly', 6, 'active', 'Scenario 6b: Overdue > 3 months with partial payment'),
    ('CONT-2026-009', 'INV-2026-0009', 'PLAN-6M', '2026-11-10', '2026-12-10', 81000.00, 21000.00, 60000.00, 'monthly', 6, 'active', 'Active contract with December collection'),
    ('CONT-2026-010', 'INV-2026-0010', 'PLAN-3M', '2026-09-05', '2026-10-05', 49500.00, 19500.00, 30000.00, 'monthly', 3, 'completed', 'Fully paid contract with December final payment')
) AS v(contract_number, invoice_number, plan_code, contract_date, start_date, total_amount, down_payment, financed_amount, frequency, duration_count, status, notes)
JOIN sales s ON s.invoice_number = v.invoice_number
JOIN installment_plans p ON p.plan_code = v.plan_code
ON CONFLICT (contract_number) DO NOTHING;

-- 3. Installment Schedules for all 10 contracts
INSERT INTO installment_schedule (contract_id, installment_number, due_date, due_amount, status)
SELECT c.id, v.inst_num, v.due_date::date, v.due_amount, v.status
FROM (
  VALUES
    -- CONT-2026-001 (Fully paid)
    ('CONT-2026-001', 1, '2026-08-05', 30000.00, 'paid'),
    ('CONT-2026-001', 2, '2026-09-05', 30000.00, 'paid'),
    ('CONT-2026-001', 3, '2026-10-05', 30000.00, 'paid'),
    -- CONT-2026-002 (Active with upcoming)
    ('CONT-2026-002', 1, '2026-11-10', 15000.00, 'paid'),
    ('CONT-2026-002', 2, '2026-12-10', 15000.00, 'paid'),
    ('CONT-2026-002', 3, '2027-01-10', 15000.00, 'pending'),
    ('CONT-2026-002', 4, '2027-02-10', 15000.00, 'pending'),
    ('CONT-2026-002', 5, '2027-03-10', 15000.00, 'pending'),
    ('CONT-2026-002', 6, '2027-04-10', 15000.00, 'pending'),
    -- CONT-2026-003 (Partially paid)
    ('CONT-2026-003', 1, '2026-11-18', 12000.00, 'paid'),
    ('CONT-2026-003', 2, '2026-12-18', 12000.00, 'partially_paid'),
    ('CONT-2026-003', 3, '2027-01-18', 12000.00, 'pending'),
    ('CONT-2026-003', 4, '2027-02-18', 12000.00, 'pending'),
    ('CONT-2026-003', 5, '2027-03-18', 12000.00, 'pending'),
    ('CONT-2026-003', 6, '2027-04-18', 12000.00, 'pending'),
    -- CONT-2026-004 (Overdue from last month: Nov 2026)
    ('CONT-2026-004', 1, '2026-10-15', 20000.00, 'paid'),
    ('CONT-2026-004', 2, '2026-11-15', 20000.00, 'overdue'),
    ('CONT-2026-004', 3, '2026-12-15', 20000.00, 'overdue'),
    ('CONT-2026-004', 4, '2027-01-15', 20000.00, 'pending'),
    ('CONT-2026-004', 5, '2027-02-15', 20000.00, 'pending'),
    ('CONT-2026-004', 6, '2027-03-15', 20000.00, 'pending'),
    -- CONT-2026-005 (Multiple overdue: Oct, Nov, Dec 2026)
    ('CONT-2026-005', 1, '2026-10-10', 20000.00, 'overdue'),
    ('CONT-2026-005', 2, '2026-11-10', 20000.00, 'overdue'),
    ('CONT-2026-005', 3, '2026-12-10', 20000.00, 'overdue'),
    ('CONT-2026-005', 4, '2027-01-10', 20000.00, 'pending'),
    ('CONT-2026-005', 5, '2027-02-10', 20000.00, 'pending'),
    ('CONT-2026-005', 6, '2027-03-10', 20000.00, 'pending'),
    -- CONT-2026-006 (3 months overdue: Sep 2026)
    ('CONT-2026-006', 1, '2026-09-15', 15000.00, 'overdue'),
    ('CONT-2026-006', 2, '2026-10-15', 15000.00, 'overdue'),
    ('CONT-2026-006', 3, '2026-11-15', 15000.00, 'overdue'),
    ('CONT-2026-006', 4, '2026-12-15', 15000.00, 'overdue'),
    ('CONT-2026-006', 5, '2027-01-15', 15000.00, 'pending'),
    ('CONT-2026-006', 6, '2027-02-15', 15000.00, 'pending'),
    -- CONT-2026-007 (> 3 months overdue: Jul 2026)
    ('CONT-2026-007', 1, '2026-07-20', 10000.00, 'overdue'),
    ('CONT-2026-007', 2, '2026-08-20', 10000.00, 'overdue'),
    ('CONT-2026-007', 3, '2026-09-20', 10000.00, 'overdue'),
    ('CONT-2026-007', 4, '2026-10-20', 10000.00, 'overdue'),
    ('CONT-2026-007', 5, '2026-11-20', 10000.00, 'overdue'),
    ('CONT-2026-007', 6, '2026-12-20', 10000.00, 'overdue'),
    -- CONT-2026-008 (> 3 months overdue with partial payment: Aug 2026)
    ('CONT-2026-008', 1, '2026-08-05', 10000.00, 'partially_paid'),
    ('CONT-2026-008', 2, '2026-09-05', 10000.00, 'overdue'),
    ('CONT-2026-008', 3, '2026-10-05', 10000.00, 'overdue'),
    ('CONT-2026-008', 4, '2026-11-05', 10000.00, 'overdue'),
    ('CONT-2026-008', 5, '2026-12-05', 10000.00, 'overdue'),
    ('CONT-2026-008', 6, '2027-01-05', 10000.00, 'pending'),
    -- CONT-2026-009 (Active with December collection)
    ('CONT-2026-009', 1, '2026-12-10', 10000.00, 'paid'),
    ('CONT-2026-009', 2, '2027-01-10', 10000.00, 'pending'),
    ('CONT-2026-009', 3, '2027-02-10', 10000.00, 'pending'),
    ('CONT-2026-009', 4, '2027-03-10', 10000.00, 'pending'),
    ('CONT-2026-009', 5, '2027-04-10', 10000.00, 'pending'),
    ('CONT-2026-009', 6, '2027-05-10', 10000.00, 'pending'),
    -- CONT-2026-010 (Fully paid)
    ('CONT-2026-010', 1, '2026-10-05', 10000.00, 'paid'),
    ('CONT-2026-010', 2, '2026-11-05', 10000.00, 'paid'),
    ('CONT-2026-010', 3, '2026-12-05', 10000.00, 'paid')
) AS v(contract_number, inst_num, due_date, due_amount, status)
JOIN installment_contracts c ON c.contract_number = v.contract_number
ON CONFLICT (contract_id, installment_number) DO NOTHING;

-- 4. Installment Payments (linked to corresponding schedule items)
INSERT INTO installment_payments (
  schedule_id, payment_id, payment_date, paid_amount, payment_method, receipt_number, notes
)
SELECT
  sch.id,
  NULL,
  v.payment_date::date,
  v.paid_amount,
  v.payment_method,
  v.receipt_number,
  v.notes
FROM (
  VALUES
    ('CONT-2026-001', 1, '2026-08-05', 30000.00, 'cash', 'INST-RCPT-001', 'Installment 1 full payment'),
    ('CONT-2026-001', 2, '2026-09-05', 30000.00, 'bank_transfer', 'INST-RCPT-002', 'Installment 2 full payment'),
    ('CONT-2026-001', 3, '2026-10-05', 30000.00, 'cash', 'INST-RCPT-003', 'Final installment full payment'),
    ('CONT-2026-002', 1, '2026-11-10', 15000.00, 'mobile_wallet', 'INST-RCPT-004', 'November installment paid'),
    ('CONT-2026-002', 2, '2026-12-10', 15000.00, 'bank_transfer', 'INST-RCPT-005', 'December installment collected'),
    ('CONT-2026-003', 1, '2026-11-18', 12000.00, 'cash', 'INST-RCPT-006', 'November installment paid'),
    ('CONT-2026-003', 2, '2026-12-18', 6000.00, 'cash', 'INST-RCPT-007', 'Partial December payment (6,000 of 12,000)'),
    ('CONT-2026-004', 1, '2026-10-15', 20000.00, 'cash', 'INST-RCPT-008', 'October installment paid'),
    ('CONT-2026-008', 1, '2026-08-12', 4000.00, 'cash', 'INST-RCPT-009', 'Partial August payment (4,000 of 10,000)'),
    ('CONT-2026-009', 1, '2026-12-12', 10000.00, 'mobile_wallet', 'INST-RCPT-010', 'December installment collected'),
    ('CONT-2026-010', 1, '2026-10-05', 10000.00, 'cash', 'INST-RCPT-011', 'October installment paid'),
    ('CONT-2026-010', 2, '2026-11-05', 10000.00, 'cash', 'INST-RCPT-012', 'November installment paid'),
    ('CONT-2026-010', 3, '2026-12-05', 10000.00, 'bank_transfer', 'INST-RCPT-013', 'Final December installment paid')
) AS v(contract_number, inst_num, payment_date, paid_amount, payment_method, receipt_number, notes)
JOIN installment_contracts c ON c.contract_number = v.contract_number
JOIN installment_schedule sch ON sch.contract_id = c.id AND sch.installment_number = v.inst_num
ON CONFLICT (receipt_number) DO NOTHING;
