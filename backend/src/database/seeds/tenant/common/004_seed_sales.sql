-- 004_seed_sales.sql
-- Seed 10 sales invoices and their sale items

INSERT INTO sales (
  invoice_number, customer_id, sale_date, sale_type,
  discount_amount, tax_amount, status, notes
)
VALUES
  ('INV-2026-0001', (SELECT id FROM customers WHERE customer_code = 'CUST-001'), '2026-07-05', 'installment', 0.00, 0.00, 'completed', '55-inch LED TV sale'),
  ('INV-2026-0002', (SELECT id FROM customers WHERE customer_code = 'CUST-002'), '2026-10-10', 'installment', 0.00, 0.00, 'completed', 'Inverter Refrigerator sale'),
  ('INV-2026-0003', (SELECT id FROM customers WHERE customer_code = 'CUST-003'), '2026-10-18', 'installment', 0.00, 0.00, 'completed', 'Front load washer sale'),
  ('INV-2026-0004', (SELECT id FROM customers WHERE customer_code = 'CUST-004'), '2026-09-15', 'installment', 0.00, 0.00, 'completed', '1.5 Ton Inverter AC sale'),
  ('INV-2026-0005', (SELECT id FROM customers WHERE customer_code = 'CUST-005'), '2026-09-10', 'installment', 0.00, 0.00, 'completed', 'HP Core i5 Laptop sale'),
  ('INV-2026-0006', (SELECT id FROM customers WHERE customer_code = 'CUST-006'), '2026-08-15', 'installment', 0.00, 0.00, 'completed', 'Samsung Galaxy A55 sale'),
  ('INV-2026-0007', (SELECT id FROM customers WHERE customer_code = 'CUST-007'), '2026-06-20', 'installment', 0.00, 0.00, 'completed', 'UPS + Tubular Battery bundle'),
  ('INV-2026-0008', (SELECT id FROM customers WHERE customer_code = 'CUST-008'), '2026-07-05', 'installment', 0.00, 0.00, 'completed', '43-inch Android TV sale'),
  ('INV-2026-0009', (SELECT id FROM customers WHERE customer_code = 'CUST-009'), '2026-11-10', 'installment', 0.00, 0.00, 'completed', 'Redmi Note 13 Pro sale'),
  ('INV-2026-0010', (SELECT id FROM customers WHERE customer_code = 'CUST-010'), '2026-09-05', 'cash', 0.00, 0.00, 'completed', 'Soundbar + Stabilizer sale')
ON CONFLICT (invoice_number) DO NOTHING;

INSERT INTO sale_items (
  sale_id, product_id, quantity, unit_price, unit_cost_at_sale, discount_amount
)
SELECT s.id, pr.id, v.qty, v.unit_price, v.unit_cost, 0.00
FROM (
  VALUES
    ('INV-2026-0001', 'PROD-001', 1, 128000.00, 112000.00),
    ('INV-2026-0002', 'PROD-002', 1, 122000.00, 105000.00),
    ('INV-2026-0003', 'PROD-003', 1, 96000.00, 82000.00),
    ('INV-2026-0004', 'PROD-004', 1, 165000.00, 142000.00),
    ('INV-2026-0005', 'PROD-005', 1, 158000.00, 138000.00),
    ('INV-2026-0006', 'PROD-006', 1, 124000.00, 108000.00),
    ('INV-2026-0007', 'PROD-008', 1, 39500.00, 32000.00),
    ('INV-2026-0007', 'PROD-009', 1, 48000.00, 41000.00),
    ('INV-2026-0008', 'PROD-011', 1, 79000.00, 68000.00),
    ('INV-2026-0009', 'PROD-012', 1, 81000.00, 69000.00),
    ('INV-2026-0010', 'PROD-007', 1, 31000.00, 24000.00),
    ('INV-2026-0010', 'PROD-010', 1, 18500.00, 14500.00)
) AS v(invoice_number, product_code, qty, unit_price, unit_cost)
JOIN sales s ON s.invoice_number = v.invoice_number
JOIN products pr ON pr.product_code = v.product_code
WHERE NOT EXISTS (
  SELECT 1 FROM sale_items si
  WHERE si.sale_id = s.id AND si.product_id = pr.id
);
