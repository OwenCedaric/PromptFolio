-- PromptFolio optimized SQLite / Cloudflare D1 schema
-- Normalized versions & tags + partial covering indexes + external-content FTS5

CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  imageUrl TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Other',
  tags TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'PUBLISHED',
  copyright TEXT NOT NULL DEFAULT 'None / Unspecified',
  author TEXT,
  topic TEXT,
  currentVersionId TEXT NOT NULL DEFAULT '',
  currentContent TEXT NOT NULL DEFAULT '',
  versionCount INTEGER NOT NULL DEFAULT 1,
  updatedAt INTEGER NOT NULL,
  isFavorite INTEGER NOT NULL DEFAULT 0
);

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

-- Partial & covering indexes: zero-sort public feeds, O(log N) lookups, zero-join tag sitemap
CREATE TABLE IF NOT EXISTS site_cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updatedAt INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_prompts_public_feed
  ON prompts(updatedAt DESC, id DESC) WHERE status != 'PRIVATE';

CREATE INDEX IF NOT EXISTS idx_prompts_all_feed
  ON prompts(updatedAt DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_prompts_public_category
  ON prompts(category, updatedAt DESC, id DESC) WHERE status != 'PRIVATE';

CREATE INDEX IF NOT EXISTS idx_prompts_public_topic
  ON prompts(topic, updatedAt DESC, id DESC) WHERE status != 'PRIVATE';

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

CREATE INDEX IF NOT EXISTS idx_prompts_dedup
  ON prompts(title, category, updatedAt DESC);

CREATE INDEX IF NOT EXISTS idx_prompt_versions_prompt
  ON prompt_versions(promptId, createdAt DESC);

CREATE INDEX IF NOT EXISTS idx_prompt_tags_prompt
  ON prompt_tags(promptId);

CREATE INDEX IF NOT EXISTS idx_prompt_tags_public_agg
  ON prompt_tags(tag, updatedAt DESC) WHERE isPublic = 1;

CREATE INDEX IF NOT EXISTS idx_prompt_tags_tag_updated
  ON prompt_tags(tag, updatedAt DESC, promptId DESC);

-- External-content FTS5 (stores inverted index only; synced atomically in DB.batch writes)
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
