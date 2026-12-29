-- Reorganize the menu into: Ghee Roast Dosas, Millet Dosas, Tiffins, Idly Fries, Uthappams,
-- Sweets, Beverages, General (+ Add-ons kept as its own category).
-- Existing categories are renamed in place so their ids (kitchen filters, item links) stay valid.
-- Updates by id, so item names are unaffected.

BEGIN;

-- Rename and reorder existing categories
UPDATE categories SET name = 'Ghee Roast Dosas', description = '', display_order = 0, updated_at = NOW()
  WHERE id = '0dcb1383-cc00-4843-b6a0-7539abeb5c51'; -- was Signature Pan Roast Dosas
UPDATE categories SET name = 'Millet Dosas', display_order = 1, updated_at = NOW()
  WHERE id = '246dcc0d-e865-4061-8f00-947a915bb143'; -- was Millet Ragi Dosas
UPDATE categories SET name = 'Tiffins', display_order = 2, updated_at = NOW()
  WHERE id = 'eb27c2d8-9943-475e-90bb-9e06b5be7642'; -- was Tiffin @ Ramani's
UPDATE categories SET name = 'Idly Fries', display_order = 3, updated_at = NOW()
  WHERE id = '6b73875f-92f5-4b93-8565-425012fc0beb'; -- was Starters
UPDATE categories SET name = 'Uthappams', display_order = 4, updated_at = NOW()
  WHERE id = '2ab63c3b-0dbe-4b9d-a1b4-1c29c9bb55b9'; -- was Signature Pan Uttappams
UPDATE categories SET name = 'Sweets', display_order = 5, updated_at = NOW()
  WHERE id = 'a6080350-169c-49bf-bda3-c211807128a4'; -- was Sweets and Beverages
UPDATE categories SET display_order = 8, updated_at = NOW()
  WHERE id = '7e955e2e-3d15-4a23-a854-44a75e20abac'; -- Add-ons

-- New categories
INSERT INTO categories (id, name, description, display_order, is_active) VALUES
  ('90adc825-d7f7-4325-935f-4747dee88225', 'Beverages', '', 6, true),
  ('4d7c1bf6-16e1-46f3-a797-4d544ee2e199', 'General', '', 7, true);

-- Beverages: drinks from Sweets and Beverages, plus water
UPDATE menu_items SET category_id = '90adc825-d7f7-4325-935f-4747dee88225', display_order = 0
  WHERE id = '8282cd9c-e1d7-4770-96b3-677a07f85329'; -- Kumbakonam Filter Coffee (Regular)
UPDATE menu_items SET category_id = '90adc825-d7f7-4325-935f-4747dee88225', display_order = 1
  WHERE id = 'befec875-49f5-4c99-90f8-9d59d1e5a388'; -- Sugarfree Kumbakonam filter coffee
UPDATE menu_items SET category_id = '90adc825-d7f7-4325-935f-4747dee88225', display_order = 2
  WHERE id = '589b94d5-6f58-40fb-bad4-75a1f1acea89'; -- Cold Coffee Shake
UPDATE menu_items SET category_id = '90adc825-d7f7-4325-935f-4747dee88225', display_order = 3
  WHERE id = '208918b9-804d-4572-875d-0db48a6ef07f'; -- Buttermilk/Chaas
UPDATE menu_items SET category_id = '90adc825-d7f7-4325-935f-4747dee88225', display_order = 4
  WHERE id = '45aa51c6-168d-4fd2-a3d9-f164bd5edac8'; -- Rose lassi
UPDATE menu_items SET category_id = '90adc825-d7f7-4325-935f-4747dee88225', display_order = 5
  WHERE id = '4ef99cd4-47e6-460e-a104-65e2309fd20c'; -- 100% Natural Kokkum Sharbat
UPDATE menu_items SET category_id = '90adc825-d7f7-4325-935f-4747dee88225', display_order = 6
  WHERE id = '0136aca3-283c-48fb-a64e-d6b63903ef22'; -- Water 1ltr
UPDATE menu_items SET category_id = '90adc825-d7f7-4325-935f-4747dee88225', display_order = 7
  WHERE id = '1a822223-9681-4167-8cd2-bc2ae8b928c6'; -- Water 500ml

-- General: plain (non-ghee) Masala Dosa and the combos
UPDATE menu_items SET category_id = '4d7c1bf6-16e1-46f3-a797-4d544ee2e199', display_order = 0
  WHERE id = 'f5690e56-1223-4a9f-8e45-0a6c31be36bd'; -- Masala Dosa
UPDATE menu_items SET category_id = '4d7c1bf6-16e1-46f3-a797-4d544ee2e199', display_order = 1
  WHERE id = '094d3460-55c6-47f0-b480-97230f0fabf1'; -- Sweet + Coffee Combo
UPDATE menu_items SET category_id = '4d7c1bf6-16e1-46f3-a797-4d544ee2e199', display_order = 2
  WHERE id = '0cf3f776-2c26-4230-afe5-c31476b8385a'; -- 2 x Classic Thin Roast Mini Dosas
UPDATE menu_items SET category_id = '4d7c1bf6-16e1-46f3-a797-4d544ee2e199', display_order = 3
  WHERE id = '340fc9ba-f0f7-4a45-874e-6e10978c6a65'; -- 6 x Classic Thin Roast Mini Dosas
UPDATE menu_items SET category_id = '4d7c1bf6-16e1-46f3-a797-4d544ee2e199', display_order = 4
  WHERE id = '0eb01a40-0be4-459e-b3a0-229d910b8cd9'; -- Grand Chola Combo

-- Combos and water are now empty; hide rather than delete
UPDATE categories SET is_active = false, updated_at = NOW()
  WHERE id IN ('d1688ae7-c7e0-41e6-8364-46d1ac227086', 'f579279a-cef9-46be-94ad-f9bc73bb1156');

COMMIT;
