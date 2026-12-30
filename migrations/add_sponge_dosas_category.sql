-- Add a Sponge Dosas category right after Ghee Roast Dosas and move the sponge dosas into it
-- (they were under Tiffins). Item availability is unchanged.

BEGIN;

-- Make room at display_order 1
UPDATE categories SET display_order = display_order + 1, updated_at = NOW()
  WHERE display_order >= 1;

INSERT INTO categories (id, name, description, display_order, is_active) VALUES
  ('62390813-fb47-4e45-984f-6a2684357f18', 'Sponge Dosas', '', 1, true);

UPDATE menu_items SET category_id = '62390813-fb47-4e45-984f-6a2684357f18', display_order = 0
  WHERE id = '6245d3e2-d68a-4f2f-a0d4-69296d112bf7'; -- Sponge Dosai Vadacurry - 2
UPDATE menu_items SET category_id = '62390813-fb47-4e45-984f-6a2684357f18', display_order = 1
  WHERE id = 'f38e24bd-34b1-4043-8d5c-0632bec63d22'; -- Sponge dosa with sambhar
UPDATE menu_items SET category_id = '62390813-fb47-4e45-984f-6a2684357f18', display_order = 2
  WHERE id = 'f18d36e8-6a27-4b0f-af33-aac2d34ff972'; -- Sponge dosa with vegetable kurma

COMMIT;
