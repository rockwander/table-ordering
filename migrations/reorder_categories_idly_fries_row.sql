-- Order the categories so the thumbnail grid reads:
--   Ghee Roast, Sponge, Millet, Tiffins
--   Idly Fries, Sweets, Beverages, Uthappams, (Add-ons, scroll to see)
-- General keeps its place before Add-ons; it has no thumbnail.

BEGIN;

UPDATE categories SET display_order = 4, updated_at = NOW() WHERE id = '6b73875f-92f5-4b93-8565-425012fc0beb'; -- Idly Fries
UPDATE categories SET display_order = 5, updated_at = NOW() WHERE id = 'a6080350-169c-49bf-bda3-c211807128a4'; -- Sweets
UPDATE categories SET display_order = 6, updated_at = NOW() WHERE id = '90adc825-d7f7-4325-935f-4747dee88225'; -- Beverages
UPDATE categories SET display_order = 7, updated_at = NOW() WHERE id = '2ab63c3b-0dbe-4b9d-a1b4-1c29c9bb55b9'; -- Uthappams
UPDATE categories SET display_order = 8, updated_at = NOW() WHERE id = '4d7c1bf6-16e1-46f3-a797-4d544ee2e199'; -- General
UPDATE categories SET display_order = 9, updated_at = NOW() WHERE id = '7e955e2e-3d15-4a23-a854-44a75e20abac'; -- Add-ons

COMMIT;
