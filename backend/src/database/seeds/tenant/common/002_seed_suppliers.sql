-- 002_seed_suppliers.sql
-- Seed 10 Pakistani electronics suppliers

INSERT INTO suppliers (supplier_code, supplier_name, contact_person, phone, email, address, city, status)
VALUES
  ('SUP-001', 'Lahore Electronics Distributors', 'Tariq Mehmood', '+923004112201', 'sales@lahoreelec.pk', 'Hall Road, Electronics Market', 'Lahore', 'active'),
  ('SUP-002', 'Karachi Home Appliances Co.', 'Salman Ahmed', '+923214112202', 'orders@karachiappliances.pk', 'Saddar Electronics Plaza', 'Karachi', 'active'),
  ('SUP-003', 'Haier Pakistan Wholesale', 'Imran Malik', '+923334112203', 'b2b@haierdist.pk', 'Sundar Industrial Estate', 'Lahore', 'active'),
  ('SUP-004', 'Dawlance Regional Depot', 'Farhan Qadir', '+923014112204', 'depot@dawlancepk.example', 'Korangi Industrial Area', 'Karachi', 'active'),
  ('SUP-005', 'Gree Climate Solutions PK', 'Waseem Abbas', '+923454112205', 'supply@greepk.example', 'I-9 Industrial Sector', 'Islamabad', 'active'),
  ('SUP-006', 'TechZone IT & Laptops', 'Adeel Akhtar', '+923124112206', 'b2b@techzone.pk', 'Hafeez Center, Gulberg III', 'Lahore', 'active'),
  ('SUP-007', 'MobileLink Distributors', 'Kashif Ali', '+923024112207', 'trade@mobilelink.pk', 'Star City Mall, Saddar', 'Karachi', 'active'),
  ('SUP-008', 'PowerBackup & Solar Traders', 'Noman Siddiq', '+923224112208', 'info@powerbackup.pk', 'Brandreth Road', 'Lahore', 'active'),
  ('SUP-009', 'Osaka Battery Works', 'Rizwan Butt', '+923344112209', 'dist@osakaworks.example', 'Ferozepur Road', 'Lahore', 'active'),
  ('SUP-010', 'Prime Audio & Accessories', 'Junaid Ashraf', '+923004112210', 'sales@primeaudio.pk', 'Imperial Market, Raja Bazaar', 'Rawalpindi', 'active')
ON CONFLICT (supplier_code) DO NOTHING;
