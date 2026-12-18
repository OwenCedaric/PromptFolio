import {
  D1PreparedStatement, PRIVATE_CACHE, PUBLIC_CACHE, PagesContext,
  isAuthorized, jsonResponse, mapPromptRow, parseJsonBody, requireAuth,
} from '../../../server/cf';

const VALID_STATUSES = new Set(['DRAFT', 'PUBLISHED', 'PRIVATE']);
const LIST_COLS = 'p.id, p.title, p.description, p.imageUrl, p.category, p.tags, p.status, p.copyright, p.author, p.topic, p.currentVersionId, p.currentContent, p.versionCount, p.updatedAt, p.isFavorite';

const toFtsQuery = (raw: string) =>
  raw.trim().split(/\s+/).filter(Boolean).slice(0, 12).map((t) => `"${t.replace(/"/g, '""')}"*`).join(' ');

export const onRequestGet = async (context: PagesContext) => {
  try {
    const authed = isAuthorized(context);
    const url = new URL(context.request.url);
    const q = url.searchParams.get('q')?.trim() || '';
    const cursor = url.searchParams.get('cursor')?.trim() || '';
    const limit = url.searchParams.get('limit') ? Math.min(Math.max(parseInt(url.searchParams.get('limit')!, 10) || 12, 1), 200) : 0;

    const joins: string[] = [], where: string[] = [], binds: unknown[] = [];
    if (!authed) where.push("p.status != 'PRIVATE'");
    if (q) {
      const fts = toFtsQuery(q);
      if (fts) { joins.push('JOIN prompts_fts fts ON fts.rowid = p.rowid'); where.push('prompts_fts MATCH ?'); binds.push(fts); }
    }
    if (cursor.includes('_')) {
      const sep = cursor.indexOf('_'), ts = Number(cursor.slice(0, sep)), cid = cursor.slice(sep + 1);
      if (Number.isFinite(ts) && cid) { where.push('(p.updatedAt, p.id) < (?, ?)'); binds.push(ts, cid); }
    }

    const sql = `SELECT ${LIST_COLS} FROM prompts p${joins.length ? ` ${joins.join(' ')}` : ''}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY p.updatedAt DESC, p.id DESC${limit > 0 ? ' LIMIT ?' : ''}`;
    if (limit > 0) binds.push(limit);

    const stmt = context.env.DB.prepare(sql);
    const { results } = await (binds.length ? stmt.bind(...binds) : stmt).all();
    return jsonResponse(results.map((r) => mapPromptRow(r)), 200, authed ? PRIVATE_CACHE : PUBLIC_CACHE);
  } catch (err) {
    console.error('GET /api/prompts error:', err);
    return jsonResponse({ error: 'Failed to load prompts' }, 500);
  }
};

export const onRequestPost = async (context: PagesContext) => {
  const authError = requireAuth(context);
  if (authError) return authError;

  const data = await parseJsonBody<Record<string, unknown>>(context.request);
  if (!data || typeof data.id !== 'string' || !data.id.trim() || typeof data.title !== 'string' || !data.title.trim()) {
    return jsonResponse({ error: 'Missing required fields: id and title' }, 400);
  }

  try {
    const db = context.env.DB, now = Date.now();
    const id = data.id.trim(), title = data.title.trim();
    const description = typeof data.description === 'string' ? data.description : '';
    const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl.trim() : '';
    const category = typeof data.category === 'string' && data.category ? data.category : 'Other';
    const status = typeof data.status === 'string' && VALID_STATUSES.has(data.status) ? data.status : 'PUBLISHED';
    const copyright = typeof data.copyright === 'string' && data.copyright ? data.copyright : 'None / Unspecified';
    const author = typeof data.author === 'string' && data.author.trim() ? data.author.trim() : null;
    const topic = typeof data.topic === 'string' && data.topic.trim() ? data.topic.trim() : null;
    const updatedAt = typeof data.updatedAt === 'number' && Number.isFinite(data.updatedAt) ? data.updatedAt : now;
    const isFavInt = data.isFavorite ? 1 : 0;

    const dup = await db
      .prepare('SELECT id FROM prompts WHERE title = ? AND category = ? AND author IS ? AND updatedAt > ? AND id != ? LIMIT 1')
      .bind(title, category, author, updatedAt - 5000, id)
      .first<{ id: string }>();
    if (dup) return jsonResponse({ success: true, deduplicated: true, id: dup.id });

    const cleanTags = Array.from(new Set((Array.isArray(data.tags) ? data.tags : []).filter((t): t is string => typeof t === 'string').map((t) => t.trim()).filter(Boolean)));
    const rawVersions = Array.isArray(data.versions) ? data.versions : [];
    const versionsList: Array<{ id: string; content: string; createdAt: number; note?: string }> = [];
    for (const item of rawVersions) {
      if (!item || typeof item !== 'object') continue;
      const v = item as Record<string, unknown>;
      const vid = typeof v.id === 'string' && v.id ? v.id : crypto.randomUUID();
      const content = typeof v.content === 'string' ? v.content : '';
      const createdAt = typeof v.createdAt === 'number' && Number.isFinite(v.createdAt) ? v.createdAt : now;
      const prev = versionsList[versionsList.length - 1];
      if (prev && prev.content === content && Math.abs(createdAt - prev.createdAt) < 10000) continue;
      versionsList.push({ id: vid, content, createdAt, note: typeof v.note === 'string' && v.note ? v.note : undefined });
    }
    if (versionsList.length === 0) {
      versionsList.push({
        id: typeof data.currentVersionId === 'string' && data.currentVersionId ? data.currentVersionId : crypto.randomUUID(),
        content: typeof data.currentContent === 'string' ? data.currentContent : '',
        createdAt: updatedAt,
        note: 'Initial Draft',
      });
    }

    const activeVer = versionsList.find((v) => v.id === data.currentVersionId) || versionsList[versionsList.length - 1];
    const tagsStr = JSON.stringify(cleanTags);

    const stmts: D1PreparedStatement[] = [
      db.prepare("INSERT INTO prompts_fts(prompts_fts, rowid, title, description, currentContent, tags, author, topic, category) SELECT 'delete', rowid, title, description, currentContent, tags, COALESCE(author,''), COALESCE(topic,''), category FROM prompts WHERE id = ?").bind(id),
      db.prepare(`INSERT INTO prompts (id, title, description, imageUrl, category, tags, status, copyright, author, topic, currentVersionId, currentContent, versionCount, updatedAt, isFavorite)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description, imageUrl=excluded.imageUrl, category=excluded.category, tags=excluded.tags, status=excluded.status, copyright=excluded.copyright, author=excluded.author, topic=excluded.topic, currentVersionId=excluded.currentVersionId, currentContent=excluded.currentContent, versionCount=excluded.versionCount, updatedAt=excluded.updatedAt, isFavorite=excluded.isFavorite`)
        .bind(id, title, description, imageUrl, category, tagsStr, status, copyright, author, topic, activeVer.id, activeVer.content, versionsList.length, updatedAt, isFavInt),
      db.prepare('DELETE FROM prompt_versions WHERE promptId = ?').bind(id),
      db.prepare('DELETE FROM prompt_tags WHERE promptId = ?').bind(id),
    ];

    for (let i = 0; i < versionsList.length; i += 15) {
      const c = versionsList.slice(i, i + 15);
      stmts.push(db.prepare(`INSERT INTO prompt_versions (id, promptId, content, note, createdAt) VALUES ${c.map(() => '(?, ?, ?, ?, ?)').join(', ')}`).bind(...c.flatMap((v) => [v.id, id, v.content, v.note ?? null, v.createdAt])));
    }
    const isPublicTag = status !== 'PRIVATE' ? 1 : 0;
    for (let i = 0; i < cleanTags.length; i += 22) {
      const c = cleanTags.slice(i, i + 22);
      stmts.push(db.prepare(`INSERT OR IGNORE INTO prompt_tags (promptId, tag, isPublic, updatedAt) VALUES ${c.map(() => '(?, ?, ?, ?)').join(', ')}`).bind(...c.flatMap((t) => [id, t, isPublicTag, updatedAt])));
    }
    stmts.push(db.prepare("INSERT INTO prompts_fts(rowid, title, description, currentContent, tags, author, topic, category) SELECT rowid, title, description, currentContent, tags, COALESCE(author,''), COALESCE(topic,''), category FROM prompts WHERE id = ?").bind(id));

    await db.batch(stmts);
    return jsonResponse({ success: true, id });
  } catch (err) {
    console.error('POST /api/prompts error:', err);
    return jsonResponse({ error: 'Failed to save prompt' }, 500);
  }
};
