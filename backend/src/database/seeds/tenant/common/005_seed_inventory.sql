-- 005_seed_inventory.sql
-- Seed inventory_movements from received purchases and completed sales, then reconcile inventory

-- 1. Purchase-in movements
INSERT INTO inventory_movements (
  product_id, movement_type, quantity_change, reference_type, reference_id, notes, movement_date
)
SELECT
  pi.product_id,
  'purchase_in',
  pi.quantity,
  'purchase',
  p.id,
  'Stock received from ' || p.purchase_number,
  p.purchase_date::timestamptz
FROM purchase_items pi
JOIN purchases p ON p.id = pi.purchase_id
WHERE p.status = 'received'
  AND NOT EXISTS (
    SELECT 1 FROM inventory_movements im
    WHERE im.reference_type = 'purchase'
      AND im.reference_id = p.id
      AND im.product_id = pi.product_id
  );

-- 2. Sale-out movements
INSERT INTO inventory_movements (
  product_id, movement_type, quantity_change, reference_type, reference_id, notes, movement_date
)
SELECT
  si.product_id,
  'sale_out',
  -si.quantity,
  'sale',
  s.id,
  'Stock sold on ' || s.invoice_number,
  s.sale_date::timestamptz
FROM sale_items si
JOIN sales s ON s.id = si.sale_id
WHERE s.status = 'completed'
  AND NOT EXISTS (
    SELECT 1 FROM inventory_movements im
    WHERE im.reference_type = 'sale'
      AND im.reference_id = s.id
      AND im.product_id = si.product_id
  );

-- 3. Reconcile inventory table from inventory_movements
INSERT INTO inventory (product_id, quantity_on_hand, reserved_quantity, warehouse_location, last_counted_at)
SELECT
  pr.id,
  COALESCE(SUM(im.quantity_change), 0)::integer,
  0,
  'Main Warehouse - Lahore',
  NOW()
FROM products pr
LEFT JOIN inventory_movements im ON im.product_id = pr.id
GROUP BY pr.id
ON CONFLICT (product_id) DO NOTHING;
