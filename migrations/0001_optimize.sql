-- Phase 1 (Zero-Downtime): Upgrade v1 `prompts` schema to normalized + indexed + FTS5 v2 schema.
-- Safe to run BEFORE deploying new app code (keeps legacy `versions` column intact until Phase 2).
--   npx wrangler d1 execute <DB_NAME> --remote --file=./migrations/0001_optimize.sql

ALTER TABLE prompts ADD COLUMN currentContent TEXT NOT NULL DEFAULT '';
ALTER TABLE prompts ADD COLUMN versionCount INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS prompt_versions (
  id TEXT PRIMARY KEY,
  promptId TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  note TEXT,
  createdAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS prompt_tags (
  promptId TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  isPublic INTEGER NOT NULL DEFAULT 1,
  updatedAt INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tag, promptId)
) WITHOUT ROWID;

INSERT OR IGNORE INTO prompt_versions (id, promptId, content, note, createdAt)
SELECT
  COALESCE(json_extract(je.value, '$.id'), p.id || '_v_' || je.key),
  p.id,
  COALESCE(json_extract(je.value, '$.content'), ''),
  json_extract(je.value, '$.note'),
  COALESCE(json_extract(je.value, '$.createdAt'), p.updatedAt, 0)
FROM prompts p,
json_each(CASE WHEN json_valid(p.versions) AND json_type(p.versions) = 'array' THEN p.versions ELSE '[]' END) je;

INSERT OR IGNORE INTO prompt_tags (promptId, tag, isPublic, updatedAt)
SELECT
  p.id,
  TRIM(je.value),
  CASE WHEN COALESCE(p.status, 'PUBLISHED') != 'PRIVATE' THEN 1 ELSE 0 END,
  COALESCE(p.updatedAt, 0)
FROM prompts p,
json_each(CASE WHEN json_valid(p.tags) AND json_type(p.tags) = 'array' THEN p.tags ELSE '[]' END) je
WHERE TRIM(je.value) != '';

CREATE INDEX IF NOT EXISTS idx_prompt_versions_prompt
  ON prompt_versions(promptId, createdAt DESC);

UPDATE prompts SET
  description = COALESCE(description, ''),
  imageUrl = COALESCE(imageUrl, ''),
  category = COALESCE(category, 'Other'),
  tags = CASE WHEN json_valid(tags) AND json_type(tags) = 'array' THEN tags ELSE '[]' END,
  status = COALESCE(status, 'PUBLISHED'),
  copyright = COALESCE(copyright, 'None / Unspecified'),
  currentVersionId = COALESCE(currentVersionId, ''),
  currentContent = COALESCE(
    (SELECT pv.content FROM prompt_versions pv WHERE pv.promptId = prompts.id AND pv.id = prompts.currentVersionId LIMIT 1),
    (SELECT pv.content FROM prompt_versions pv WHERE pv.promptId = prompts.id ORDER BY pv.createdAt DESC LIMIT 1),
    ''
  ),
  versionCount = MAX(1, (SELECT COUNT(*) FROM prompt_versions pv WHERE pv.promptId = prompts.id)),
  updatedAt = COALESCE(updatedAt, 0),
  isFavorite = COALESCE(isFavorite, 0);

CREATE INDEX IF NOT EXISTS idx_prompts_public_feed
  ON prompts(updatedAt DESC, id DESC) WHERE status != 'PRIVATE';

CREATE INDEX IF NOT EXISTS idx_prompts_all_feed
  ON prompts(updatedAt DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_prompts_public_category
  ON prompts(category, updatedAt DESC) WHERE status != 'PRIVATE';

CREATE INDEX IF NOT EXISTS idx_prompts_public_topic
  ON prompts(topic, updatedAt DESC)
  WHERE status != 'PRIVATE' AND topic IS NOT NULL AND topic != '';

CREATE INDEX IF NOT EXISTS idx_prompts_public_author
  ON prompts(author, updatedAt DESC)
  WHERE status != 'PRIVATE' AND author IS NOT NULL AND author != '';

CREATE INDEX IF NOT EXISTS idx_prompts_dedup
  ON prompts(title, category, updatedAt DESC);

CREATE INDEX IF NOT EXISTS idx_prompt_tags_prompt
  ON prompt_tags(promptId);

CREATE INDEX IF NOT EXISTS idx_prompt_tags_public_agg
  ON prompt_tags(tag, updatedAt DESC) WHERE isPublic = 1;

CREATE VIRTUAL TABLE IF NOT EXISTS prompts_fts USING fts5(
  title,
  description,
  currentContent,
  tags,
  author,
  topic,
  category,
  content='prompts',
  content_rowid='rowid',
  tokenize='unicode61 remove_diacritics 2',
  prefix='2 3'
);

INSERT INTO prompts_fts(prompts_fts) VALUES ('rebuild');
