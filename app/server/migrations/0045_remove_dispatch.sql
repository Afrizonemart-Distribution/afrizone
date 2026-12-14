-- Dispatch is gone from Part Time: AZM does its own deliveries. Sourcing
-- (find an order's items in your state and take them to the customer) is the
-- work that replaced it, so it becomes a tier of its own instead of living
-- under Dispatch.
--
-- Numbered 0045 so it cannot collide with 0044_task_attachments on the
-- invoice-attachment branch; wrangler applies whichever is pending.
--
-- On 2026-12-14 the live database had no tasks, workers or credentials on the
-- Dispatch tier or the vehicle papers. Every delete below is still guarded so
-- a row somebody added since is kept rather than orphaned.

INSERT INTO "Tier" ("key", "label", "description", "docLabel", "sortOrder")
SELECT 'SOURCING', 'Sourcing', 'Find an order''s items in your state and deliver them.', 'CV', 2
WHERE NOT EXISTS (SELECT 1 FROM "Tier" WHERE "key" = 'SOURCING');

UPDATE "Category" SET "tier" = 'SOURCING' WHERE "tier" = 'DISPATCH' AND "name" = 'Sourcing';
UPDATE "Task" SET "tier" = 'SOURCING' WHERE "tier" = 'DISPATCH';

-- A worker's tiers are a comma-separated string ("PROMO,DISPATCH").
UPDATE "User" SET "tiers" = TRIM(REPLACE(REPLACE(REPLACE(',' || "tiers" || ',', ',DISPATCH,', ','), ',,', ','), ',,', ','), ',')
WHERE ',' || "tiers" || ',' LIKE '%,DISPATCH,%';

DELETE FROM "Category" WHERE "name" = 'Dispatch' AND "tier" = 'DISPATCH'
  AND NOT EXISTS (SELECT 1 FROM "Task" WHERE "category" = 'Dispatch');
DELETE FROM "Category" WHERE "tier" = 'DISPATCH' AND "name" <> 'Sourcing'
  AND NOT EXISTS (SELECT 1 FROM "Task" t WHERE t."category" = "Category"."name");
DELETE FROM "Tier" WHERE "key" = 'DISPATCH'
  AND NOT EXISTS (SELECT 1 FROM "Category" WHERE "tier" = 'DISPATCH');

DELETE FROM "CredentialType"
WHERE "slug" IN ('drivers-licence', 'vehicle-registration', 'vehicle-insurance', 'afrizone-verified-dispatch')
  AND NOT EXISTS (SELECT 1 FROM "Credential" c WHERE c."credentialTypeId" = "CredentialType"."id")
  AND NOT EXISTS (SELECT 1 FROM "TaskCredentialRequirement" r WHERE r."credentialTypeId" = "CredentialType"."id");
