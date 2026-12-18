-- Phase 3: Materialized site_cache table + tie-broken filter indexes to eliminate full scans & temp sorts.
--   npx wrangler d1 execute <DB_NAME> --remote --file=./migrations/0003_cache_and_filter_indexes.sql

CREATE TABLE IF NOT EXISTS site_cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updatedAt INTEGER NOT NULL
);

DROP INDEX IF EXISTS idx_prompts_public_category;
CREATE INDEX IF NOT EXISTS idx_prompts_public_category
  ON prompts(category, updatedAt DESC, id DESC) WHERE status != 'PRIVATE';

DROP INDEX IF EXISTS idx_prompts_public_topic;
CREATE INDEX IF NOT EXISTS idx_prompts_public_topic
  ON prompts(topic, updatedAt DESC, id DESC) WHERE status != 'PRIVATE';

DROP INDEX IF EXISTS idx_prompts_public_author;
CREATE INDEX IF NOT EXISTS idx_prompts_public_author
  ON prompts(author, updatedAt DESC, id DESC) WHERE status != 'PRIVATE';

CREATE INDEX IF NOT EXISTS idx_prompts_public_favorites
  ON prompts(updatedAt DESC, id DESC)
  WHERE status != 'PRIVATE' AND isFavorite = 1;

CREATE INDEX IF NOT EXISTS idx_prompts_all_favorites
  ON prompts(updatedAt DESC, id DESC)
  WHERE isFavorite = 1;

CREATE INDEX IF NOT EXISTS idx_prompts_all_category
  ON prompts(category, updatedAt DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_prompts_all_topic
  ON prompts(topic, updatedAt DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_prompts_all_author
  ON prompts(author, updatedAt DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_prompt_tags_tag_updated
  ON prompt_tags(tag, updatedAt DESC, promptId DESC);

ANALYZE;
