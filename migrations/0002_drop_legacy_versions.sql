-- Phase 2 (Post-Deploy Cleanup): Drop legacy `versions` JSON column after new app code is deployed.
--   npx wrangler d1 execute <DB_NAME> --remote --file=./migrations/0002_drop_legacy_versions.sql

ALTER TABLE prompts DROP COLUMN versions;
