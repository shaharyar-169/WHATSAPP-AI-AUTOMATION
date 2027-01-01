-- 001_seed_customers_categories_products.sql
-- Seed 10 Pakistani customers, 10 electronics categories, and 12 electronics products

INSERT INTO customers (customer_code, full_name, phone, email, cnic, address, city, status, notes)
VALUES
  ('CUST-001', 'Muhammad Bilal Khan', '+923001112233', 'bilal.khan@example.pk', '35202-1234567-1', 'House 14, Block C, Model Town', 'Lahore', 'active', 'Regular electronics buyer'),
  ('CUST-002', 'Ayesha Siddiqui', '+923212223344', 'ayesha.siddiqui@example.pk', '42101-2345678-2', 'Flat 302, Clifton View, Block 5', 'Karachi', 'active', 'Prefers WhatsApp updates'),
  ('CUST-003', 'Usman Tariq', '+923333334455', 'usman.tariq@example.pk', '61101-3456789-3', 'Street 7, Sector F-10/3', 'Islamabad', 'active', 'Corporate office buyer'),
  ('CUST-004', 'Zainab Fatima', '+923014445566', 'zainab.fatima@example.pk', '35201-4567890-4', 'House 88, Johar Town Phase 2', 'Lahore', 'active', NULL),
  ('CUST-005', 'Hamza Raza', '+923455556677', 'hamza.raza@example.pk', '37405-5678901-5', 'Plot 21, Satellite Town', 'Rawalpindi', 'active', NULL),
  ('CUST-006', 'Sanaullah Javed', '+923126667788', 'sanaullah.j@example.pk', '33100-6789012-6', 'Main Bazaar, Peoples Colony', 'Faisalabad', 'active', 'Wholesale appliance buyer'),
  ('CUST-007', 'Hira Mansoor', '+923027778899', 'hira.mansoor@example.pk', '36302-7890123-7', 'Bosan Road, Gulgasht Colony', 'Multan', 'active', NULL),
  ('CUST-008', 'Kamran Qureshi', '+923228889900', 'kamran.q@example.pk', '17301-8901234-8', 'University Road, Hayatabad', 'Peshawar', 'active', NULL),
  ('CUST-009', 'Faisal Mahmood', '+923349990011', 'faisal.m@example.pk', '34603-9012345-9', 'Cantt View Housing Society', 'Sialkot', 'active', NULL),
  ('CUST-010', 'Nadia Imran', '+923001010202', 'nadia.imran@example.pk', '42201-0123456-0', 'Gulshan-e-Iqbal Block 13-D', 'Karachi', 'active', NULL)
ON CONFLICT (customer_code) DO NOTHING;

INSERT INTO categories (category_name, category_slug, description, status)
VALUES
  ('LED TVs', 'led-tvs', 'Smart and 4K UHD LED televisions', 'active'),
  ('Refrigerators', 'refrigerators', 'Inverter double-door and side-by-side refrigerators', 'active'),
  ('Washing Machines', 'washing-machines', 'Automatic and semi-automatic washing machines', 'active'),
  ('Air Conditioners', 'air-conditioners', 'DC Inverter split air conditioners', 'active'),
  ('Laptops', 'laptops', 'Business and consumer laptops', 'active'),
  ('Mobile Phones', 'mobile-phones', 'Smartphones and feature phones', 'active'),
  ('Speakers', 'speakers', 'Bluetooth soundbars and home audio speakers', 'active'),
  ('UPS', 'ups', 'Sine-wave UPS and solar hybrid inverters', 'active'),
  ('Batteries', 'batteries', 'Tubular and dry-cell backup batteries', 'active'),
  ('Accessories', 'accessories', 'Cables, stabilizers, remotes, and surge protectors', 'active')
ON CONFLICT (category_slug) DO NOTHING;

INSERT INTO products (
  category_id, product_code, sku, product_name, brand, model_number,
  unit, cost_price, selling_price, reorder_level, status
)
VALUES
  ((SELECT id FROM categories WHERE category_slug = 'led-tvs'), 'PROD-001', 'SKU-TV-55UHD', '55-Inch 4K Smart LED TV', 'TCL', '55P635', 'piece', 112000.00, 128000.00, 3, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'refrigerators'), 'PROD-002', 'SKU-REF-16CF', '16 Cu Ft Digital Inverter Refrigerator', 'Haier', 'HRF-438IDBA', 'piece', 105000.00, 122000.00, 2, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'washing-machines'), 'PROD-003', 'SKU-WM-9KG', '9KG Front Load Automatic Washer', 'Dawlance', 'DWF-9120', 'piece', 82000.00, 96000.00, 3, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'air-conditioners'), 'PROD-004', 'SKU-AC-15T', '1.5 Ton DC Inverter Split AC', 'Gree', 'GS-18PITH11', 'piece', 142000.00, 165000.00, 4, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'laptops'), 'PROD-005', 'SKU-LAP-I5G13', 'Core i5 13th Gen 15.6" Laptop', 'HP', '15-fd0095nia', 'piece', 138000.00, 158000.00, 2, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'mobile-phones'), 'PROD-006', 'SKU-MOB-A55', 'Galaxy A55 5G 256GB Smartphone', 'Samsung', 'SM-A556E', 'piece', 108000.00, 124000.00, 5, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'speakers'), 'PROD-007', 'SKU-SPK-SB400', '400W Dolby Soundbar with Subwoofer', 'Audionic', 'Mehfil-SB400', 'piece', 24000.00, 31000.00, 4, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'ups'), 'PROD-008', 'SKU-UPS-1200W', '1200VA Pure Sine Wave UPS', 'Homage', 'HTU-1205', 'piece', 32000.00, 39500.00, 5, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'batteries'), 'PROD-009', 'SKU-BAT-180AH', '180Ah Tall Tubular UPS Battery', 'Osaka', 'TA-1800', 'piece', 41000.00, 48000.00, 4, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'accessories'), 'PROD-010', 'SKU-ACC-STAB', '5000VA Digital Voltage Stabilizer', 'Stabimatic', 'SM-5000D', 'piece', 14500.00, 18500.00, 6, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'led-tvs'), 'PROD-011', 'SKU-TV-43FHD', '43-Inch Full HD Android TV', 'Orient', '43S720', 'piece', 68000.00, 79000.00, 3, 'active'),
  ((SELECT id FROM categories WHERE category_slug = 'mobile-phones'), 'PROD-012', 'SKU-MOB-RM13', 'Redmi Note 13 Pro 256GB', 'Xiaomi', '2312DRA50G', 'piece', 69000.00, 81000.00, 5, 'active')
ON CONFLICT (product_code) DO NOTHING;
