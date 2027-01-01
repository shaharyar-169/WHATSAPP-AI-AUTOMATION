-- 003_seed_purchases.sql
-- Seed 10 purchase invoices and their purchase items

INSERT INTO purchases (
  purchase_number, supplier_id, purchase_date, supplier_invoice_number,
  discount_amount, tax_amount, status, notes
)
VALUES
  ('PUR-2026-0001', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-001'), '2026-06-10', 'LED-INV-901', 0.00, 0.00, 'received', 'Initial LED TV stock'),
  ('PUR-2026-0002', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-003'), '2026-06-15', 'HR-INV-902', 5000.00, 0.00, 'received', 'Refrigerator stock batch'),
  ('PUR-2026-0003', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-004'), '2026-06-20', 'DW-INV-903', 0.00, 0.00, 'received', 'Washing machine stock'),
  ('PUR-2026-0004', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-005'), '2026-07-02', 'GR-INV-904', 10000.00, 0.00, 'received', 'Summer inverter AC stock'),
  ('PUR-2026-0005', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-006'), '2026-07-12', 'TZ-INV-905', 0.00, 0.00, 'received', 'HP Core i5 laptop shipment'),
  ('PUR-2026-0006', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-007'), '2026-08-05', 'ML-INV-906', 0.00, 0.00, 'received', 'Smartphones batch'),
  ('PUR-2026-0007', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-010'), '2026-08-18', 'PA-INV-907', 0.00, 0.00, 'received', 'Soundbars & stabilizers'),
  ('PUR-2026-0008', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-008'), '2026-09-04', 'PB-INV-908', 0.00, 0.00, 'received', 'Homage UPS stock'),
  ('PUR-2026-0009', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-009'), '2026-09-14', 'OB-INV-909', 0.00, 0.00, 'received', 'Tubular batteries stock'),
  ('PUR-2026-0010', (SELECT id FROM suppliers WHERE supplier_code = 'SUP-002'), '2026-10-03', 'KH-INV-910', 0.00, 0.00, 'received', 'Mixed TV and mobile restock')
ON CONFLICT (purchase_number) DO NOTHING;

-- Insert purchase_items idempotently per purchase
INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost)
SELECT p.id, pr.id, v.qty, v.unit_cost
FROM (
  VALUES
    ('PUR-2026-0001', 'PROD-001', 10, 112000.00),
    ('PUR-2026-0001', 'PROD-011', 8, 68000.00),
    ('PUR-2026-0002', 'PROD-002', 8, 105000.00),
    ('PUR-2026-0003', 'PROD-003', 8, 82000.00),
    ('PUR-2026-0004', 'PROD-004', 10, 142000.00),
    ('PUR-2026-0005', 'PROD-005', 8, 138000.00),
    ('PUR-2026-0006', 'PROD-006', 12, 108000.00),
    ('PUR-2026-0006', 'PROD-012', 12, 69000.00),
    ('PUR-2026-0007', 'PROD-007', 12, 24000.00),
    ('PUR-2026-0007', 'PROD-010', 15, 14500.00),
    ('PUR-2026-0008', 'PROD-008', 12, 32000.00),
    ('PUR-2026-0009', 'PROD-009', 12, 41000.00),
    ('PUR-2026-0010', 'PROD-001', 4, 112000.00),
    ('PUR-2026-0010', 'PROD-012', 6, 69000.00)
) AS v(purchase_number, product_code, qty, unit_cost)
JOIN purchases p ON p.purchase_number = v.purchase_number
JOIN products pr ON pr.product_code = v.product_code
WHERE NOT EXISTS (
  SELECT 1 FROM purchase_items pi
  WHERE pi.purchase_id = p.id AND pi.product_id = pr.id
);
