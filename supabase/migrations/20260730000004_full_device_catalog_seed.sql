-- Migration 20260730000004: Comprehensive Device Catalog Seeding (Types, Brands, Models)

-- 1. Ensure Device Types
INSERT INTO device_types (name, code, icon, is_enabled, is_archived, display_order)
VALUES
  ('Laptop', 'laptop', '💻', true, false, 1),
  ('Desktop', 'desktop', '🖥️', true, false, 2),
  ('Gaming PC', 'gaming_pc', '🎮', true, false, 3),
  ('Mobile', 'mobile', '📱', true, false, 4),
  ('Tablet', 'tablet', '📱', true, false, 5),
  ('Printer', 'printer', '🖨️', true, false, 6),
  ('Router', 'router', '🌐', true, false, 7),
  ('Camera', 'camera', '📷', true, false, 8),
  ('Gaming Console', 'gaming_console', '🕹️', true, false, 9),
  ('Television', 'television', '📺', false, false, 10),
  ('Refrigerator', 'refrigerator', '🧊', false, false, 11),
  ('Air Conditioner', 'air_conditioner', '❄️', false, false, 12),
  ('Washing Machine', 'washing_machine', '🧺', false, false, 13),
  ('Microwave', 'microwave', '🍿', false, false, 14),
  ('Water Purifier', 'water_purifier', '💧', false, false, 15),
  ('Smart Watch', 'smart_watch', '⌚', false, false, 16)
ON CONFLICT (code) DO UPDATE
SET is_enabled = EXCLUDED.is_enabled, is_archived = false;

-- 2. Populate Brands for Laptop
DO $$
DECLARE
  v_laptop_id UUID;
  v_desktop_id UUID;
  v_mobile_id UUID;
  v_tablet_id UUID;
  v_printer_id UUID;
  v_console_id UUID;
  v_tv_id UUID;
  v_ac_id UUID;
  v_fridge_id UUID;
BEGIN
  SELECT id INTO v_laptop_id FROM device_types WHERE code = 'laptop' LIMIT 1;
  SELECT id INTO v_desktop_id FROM device_types WHERE code = 'desktop' LIMIT 1;
  SELECT id INTO v_mobile_id FROM device_types WHERE code = 'mobile' LIMIT 1;
  SELECT id INTO v_tablet_id FROM device_types WHERE code = 'tablet' LIMIT 1;
  SELECT id INTO v_printer_id FROM device_types WHERE code = 'printer' LIMIT 1;
  SELECT id INTO v_console_id FROM device_types WHERE code = 'gaming_console' LIMIT 1;
  SELECT id INTO v_tv_id FROM device_types WHERE code = 'television' LIMIT 1;
  SELECT id INTO v_ac_id FROM device_types WHERE code = 'air_conditioner' LIMIT 1;
  SELECT id INTO v_fridge_id FROM device_types WHERE code = 'refrigerator' LIMIT 1;

  -- Insert Laptop Brands
  IF v_laptop_id IS NOT NULL THEN
    INSERT INTO device_brands (device_type_id, name, code, is_enabled, is_archived, display_order)
    VALUES
      (v_laptop_id, 'Dell', 'dell', true, false, 1),
      (v_laptop_id, 'HP', 'hp', true, false, 2),
      (v_laptop_id, 'Lenovo', 'lenovo', true, false, 3),
      (v_laptop_id, 'Apple', 'apple', true, false, 4),
      (v_laptop_id, 'Asus', 'asus', true, false, 5),
      (v_laptop_id, 'Acer', 'acer', true, false, 6),
      (v_laptop_id, 'MSI', 'msi', true, false, 7),
      (v_laptop_id, 'Samsung', 'samsung', true, false, 8),
      (v_laptop_id, 'Sony', 'sony', true, false, 9)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Insert Mobile Brands
  IF v_mobile_id IS NOT NULL THEN
    INSERT INTO device_brands (device_type_id, name, code, is_enabled, is_archived, display_order)
    VALUES
      (v_mobile_id, 'Apple', 'apple_mobile', true, false, 1),
      (v_mobile_id, 'Samsung', 'samsung_mobile', true, false, 2),
      (v_mobile_id, 'OnePlus', 'oneplus', true, false, 3),
      (v_mobile_id, 'Google Pixel', 'google_pixel', true, false, 4),
      (v_mobile_id, 'Xiaomi', 'xiaomi', true, false, 5),
      (v_mobile_id, 'Vivo', 'vivo', true, false, 6),
      (v_mobile_id, 'Oppo', 'oppo', true, false, 7)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Insert Gaming Console Brands
  IF v_console_id IS NOT NULL THEN
    INSERT INTO device_brands (device_type_id, name, code, is_enabled, is_archived, display_order)
    VALUES
      (v_console_id, 'Sony PlayStation', 'sony_ps', true, false, 1),
      (v_console_id, 'Microsoft Xbox', 'ms_xbox', true, false, 2),
      (v_console_id, 'Nintendo', 'nintendo', true, false, 3)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;
