import { D1Database } from './cf';

export interface MetaFacet {
  name: string;
  count: number;
  latest: number;
}

export interface MetaTopic extends MetaFacet {
  previewImage?: string;
}

export interface SiteMeta {
  totalPrompts: number;
  favoritesCount: number;
  latestUpdatedAt: number;
  categories: MetaFacet[];
  tags: MetaFacet[];
  authors: MetaFacet[];
  topics: MetaTopic[];
}

/**
 * Reads pre-aggregated site metadata from single-row `site_cache` (rows_read = 1),
 * rebuilding lazily via batched indexed queries only after a mutation invalidates it.
 */
export async function getSiteMeta(db: D1Database, includePrivate = false): Promise<SiteMeta> {
  const cacheKey = includePrivate ? 'meta:all' : 'meta:public';
  try {
    const row = await db.prepare('SELECT value FROM site_cache WHERE key = ? LIMIT 1').bind(cacheKey).first<{ value: string }>();
    if (row?.value) {
      const parsed = JSON.parse(row.value) as SiteMeta;
      if (parsed && typeof parsed.totalPrompts === 'number' && Array.isArray(parsed.topics)) {
        return parsed;
      }
    }
  } catch {
    // Fallback cleanly if table missing during rolling migration or corrupt JSON
  }

  const scope = includePrivate ? '1=1' : "status != 'PRIVATE'";
  const scopeP = includePrivate ? '1=1' : "p.status != 'PRIVATE'";
  const scopeP2 = includePrivate ? '1=1' : "p2.status != 'PRIVATE'";
  const tagSql = includePrivate
    ? 'SELECT tag AS name, COUNT(*) AS count, MAX(updatedAt) AS latest FROM prompt_tags GROUP BY tag ORDER BY name ASC'
    : 'SELECT tag AS name, COUNT(*) AS count, MAX(updatedAt) AS latest FROM prompt_tags WHERE isPublic = 1 GROUP BY tag ORDER BY name ASC';

  const [statsRes, catsRes, authorsRes, tagsRes, topicsRes] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN isFavorite = 1 THEN 1 ELSE 0 END), 0) AS favs, MAX(updatedAt) AS latest FROM prompts WHERE ${scope}`),
    db.prepare(`SELECT category AS name, COUNT(*) AS count, MAX(updatedAt) AS latest FROM prompts WHERE ${scope} GROUP BY category ORDER BY name ASC`),
    db.prepare(`SELECT author AS name, COUNT(*) AS count, MAX(updatedAt) AS latest FROM prompts WHERE ${scope} AND author IS NOT NULL AND author != '' GROUP BY author ORDER BY name ASC`),
    db.prepare(tagSql),
    db.prepare(
      `SELECT p.topic AS name, COUNT(*) AS count, MAX(p.updatedAt) AS latest, ` +
        `(SELECT p2.imageUrl FROM prompts p2 WHERE ${scopeP2} AND p2.topic = p.topic AND p2.imageUrl != '' ORDER BY p2.updatedAt DESC, p2.id DESC LIMIT 1) AS previewImage ` +
        `FROM prompts p WHERE ${scopeP} AND p.topic IS NOT NULL AND p.topic != '' GROUP BY p.topic ORDER BY name ASC`
    ),
  ]);

  const s = (statsRes.results[0] || {}) as { total?: number; favs?: number; latest?: number | null };
  const mapFacet = (r: Record<string, unknown>): MetaFacet => ({
    name: String(r.name || ''),
    count: Number(r.count || 0),
    latest: Number(r.latest || 0),
  });

  const meta: SiteMeta = {
    totalPrompts: Number(s.total || 0),
    favoritesCount: Number(s.favs || 0),
    latestUpdatedAt: Number(s.latest || Date.now()),
    categories: catsRes.results.map(mapFacet),
    authors: authorsRes.results.map(mapFacet),
    tags: tagsRes.results.map(mapFacet),
    topics: topicsRes.results.map((r) => ({
      ...mapFacet(r),
      previewImage: r.previewImage ? String(r.previewImage) : undefined,
    })),
  };

  try {
    await db
      .prepare('INSERT OR REPLACE INTO site_cache (key, value, updatedAt) VALUES (?, ?, ?)')
      .bind(cacheKey, JSON.stringify(meta), Date.now())
      .run();
  } catch {
    // Non-fatal if cache table unavailable before migration runs
  }

  return meta;
}
