-- 006_seed_payments.sql
-- Seed supplier outbound payments and customer inbound payments with payment_allocations

-- 1. Outbound payments to suppliers for purchases
INSERT INTO payments (
  payment_number, payment_direction, customer_id, supplier_id,
  payment_date, amount, payment_method, reference_number, notes
)
VALUES
  ('PAY-SUP-0001', 'outbound', NULL, (SELECT id FROM suppliers WHERE supplier_code = 'SUP-001'), '2026-06-12', 1664000.00, 'bank_transfer', 'TXN-SUP-901', 'Full settlement for PUR-2026-0001'),
  ('PAY-SUP-0002', 'outbound', NULL, (SELECT id FROM suppliers WHERE supplier_code = 'SUP-003'), '2026-06-18', 835000.00, 'bank_transfer', 'TXN-SUP-902', 'Full settlement for PUR-2026-0002'),
  ('PAY-SUP-0003', 'outbound', NULL, (SELECT id FROM suppliers WHERE supplier_code = 'SUP-004'), '2026-06-22', 656000.00, 'cheque', 'CHQ-SUP-903', 'Full settlement for PUR-2026-0003'),
  ('PAY-SUP-0004', 'outbound', NULL, (SELECT id FROM suppliers WHERE supplier_code = 'SUP-005'), '2026-07-05', 1410000.00, 'bank_transfer', 'TXN-SUP-904', 'Full settlement for PUR-2026-0004'),
  ('PAY-SUP-0005', 'outbound', NULL, (SELECT id FROM suppliers WHERE supplier_code = 'SUP-006'), '2026-07-15', 1104000.00, 'bank_transfer', 'TXN-SUP-905', 'Full settlement for PUR-2026-0005')
ON CONFLICT (payment_number) DO NOTHING;

INSERT INTO payment_allocations (payment_id, sale_id, purchase_id, allocated_amount)
SELECT py.id, NULL, p.id, py.amount
FROM (
  VALUES
    ('PAY-SUP-0001', 'PUR-2026-0001'),
    ('PAY-SUP-0002', 'PUR-2026-0002'),
    ('PAY-SUP-0003', 'PUR-2026-0003'),
    ('PAY-SUP-0004', 'PUR-2026-0004'),
    ('PAY-SUP-0005', 'PUR-2026-0005')
) AS v(payment_number, purchase_number)
JOIN payments py ON py.payment_number = v.payment_number
JOIN purchases p ON p.purchase_number = v.purchase_number
WHERE NOT EXISTS (
  SELECT 1 FROM payment_allocations pa
  WHERE pa.payment_id = py.id AND pa.purchase_id = p.id
);

-- 2. Inbound payments from customers for sales (down payments / full cash payments)
INSERT INTO payments (
  payment_number, payment_direction, customer_id, supplier_id,
  payment_date, amount, payment_method, reference_number, notes
)
VALUES
  ('PAY-CUS-0001', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-001'), NULL, '2026-07-05', 38000.00, 'cash', 'RCPT-001', 'Down payment on INV-2026-0001'),
  ('PAY-CUS-0002', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-002'), NULL, '2026-10-10', 32000.00, 'bank_transfer', 'RCPT-002', 'Down payment on INV-2026-0002'),
  ('PAY-CUS-0003', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-003'), NULL, '2026-10-18', 24000.00, 'cash', 'RCPT-003', 'Down payment on INV-2026-0003'),
  ('PAY-CUS-0004', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-004'), NULL, '2026-09-15', 45000.00, 'mobile_wallet', 'RCPT-004', 'Down payment on INV-2026-0004'),
  ('PAY-CUS-0005', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-005'), NULL, '2026-09-10', 38000.00, 'cash', 'RCPT-005', 'Down payment on INV-2026-0005'),
  ('PAY-CUS-0006', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-006'), NULL, '2026-08-15', 34000.00, 'bank_transfer', 'RCPT-006', 'Down payment on INV-2026-0006'),
  ('PAY-CUS-0007', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-007'), NULL, '2026-06-20', 27500.00, 'cash', 'RCPT-007', 'Down payment on INV-2026-0007'),
  ('PAY-CUS-0008', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-008'), NULL, '2026-07-05', 19000.00, 'cash', 'RCPT-008', 'Down payment on INV-2026-0008'),
  ('PAY-CUS-0009', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-009'), NULL, '2026-11-10', 21000.00, 'mobile_wallet', 'RCPT-009', 'Down payment on INV-2026-0009'),
  ('PAY-CUS-0010', 'inbound', (SELECT id FROM customers WHERE customer_code = 'CUST-010'), NULL, '2026-09-05', 49500.00, 'cash', 'RCPT-010', 'Full cash payment for INV-2026-0010')
ON CONFLICT (payment_number) DO NOTHING;

INSERT INTO payment_allocations (payment_id, sale_id, purchase_id, allocated_amount)
SELECT py.id, s.id, NULL, py.amount
FROM (
  VALUES
    ('PAY-CUS-0001', 'INV-2026-0001'),
    ('PAY-CUS-0002', 'INV-2026-0002'),
    ('PAY-CUS-0003', 'INV-2026-0003'),
    ('PAY-CUS-0004', 'INV-2026-0004'),
    ('PAY-CUS-0005', 'INV-2026-0005'),
    ('PAY-CUS-0006', 'INV-2026-0006'),
    ('PAY-CUS-0007', 'INV-2026-0007'),
    ('PAY-CUS-0008', 'INV-2026-0008'),
    ('PAY-CUS-0009', 'INV-2026-0009'),
    ('PAY-CUS-0010', 'INV-2026-0010')
) AS v(payment_number, invoice_number)
JOIN payments py ON py.payment_number = v.payment_number
JOIN sales s ON s.invoice_number = v.invoice_number
WHERE NOT EXISTS (
  SELECT 1 FROM payment_allocations pa
  WHERE pa.payment_id = py.id AND pa.sale_id = s.id
);
