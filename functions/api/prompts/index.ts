import {
  D1PreparedStatement,
  PRIVATE_CACHE,
  PUBLIC_CACHE,
  PagesContext,
  isAuthorized,
  jsonResponse,
  mapPromptRow,
  parseJsonBody,
  purgeEdgeCache,
  requireAuth,
  withEdgeCache,
} from '../../../server/cf';
import { getSiteMeta } from '../../../server/meta';

const VALID_STATUSES = new Set(['DRAFT', 'PUBLISHED', 'PRIVATE']);
const LIST_COLS = 'p.id, p.title, p.description, p.imageUrl, p.category, p.tags, p.status, p.copyright, p.author, p.topic, p.currentVersionId, p.currentContent, p.versionCount, p.updatedAt, p.isFavorite';

const toFtsQuery = (raw: string) =>
  raw.trim().split(/\s+/).filter(Boolean).slice(0, 12).map((t) => `"${t.replace(/"/g, '""')}"*`).join(' ');

export const onRequestGet = (context: PagesContext) => {
  const authed = isAuthorized(context);
  return withEdgeCache(
    context,
    300,
    async () => {
      try {
        const db = context.env.DB;
        const url = new URL(context.request.url);
        const q = url.searchParams.get('q')?.trim() || '';
        const category = url.searchParams.get('category')?.trim() || 'All';
        const tag = url.searchParams.get('tag')?.trim() || '';
        const author = url.searchParams.get('author')?.trim() || '';
        const topic = url.searchParams.get('topic')?.trim() || '';
        const sort = url.searchParams.get('sort') === 'oldest' ? 'oldest' : 'newest';
        const cursor = url.searchParams.get('cursor')?.trim() || '';
        const withTotal = url.searchParams.get('withTotal') === '1';
        const fetchAll = url.searchParams.get('all') === '1';
        const rawPage = url.searchParams.get('page');
        const rawLimit = url.searchParams.get('limit');
        const page = Math.max(1, parseInt(rawPage || '1', 10) || 1);
        const limit = fetchAll
          ? 0
          : rawLimit !== null
            ? Math.min(Math.max(parseInt(rawLimit, 10) || 12, 1), 200)
            : rawPage !== null
              ? 12
              : 0;

        const dir = sort === 'oldest' ? 'ASC' : 'DESC';
        const cursorOp = sort === 'oldest' ? '>' : '<';
        const joins: string[] = [];
        const where: string[] = [];
        const binds: unknown[] = [];

        const tagOnly = Boolean(tag) && !q && category === 'All' && !author && !topic;
        if (tag) {
          joins.push('JOIN prompt_tags pt ON pt.promptId = p.id');
          where.push('pt.tag = ?');
          binds.push(tag);
          if (!authed) where.push('pt.isPublic = 1');
        }
        if (!authed) where.push("p.status != 'PRIVATE'");
        if (category === 'Favorites') {
          where.push('p.isFavorite = 1');
        } else if (category && category !== 'All') {
          where.push('p.category = ?');
          binds.push(category);
        }
        if (author) {
          where.push('p.author = ?');
          binds.push(author);
        }
        if (topic) {
          where.push('p.topic = ?');
          binds.push(topic);
        }
        if (q) {
          const fts = toFtsQuery(q);
          if (fts) {
            joins.push('JOIN prompts_fts fts ON fts.rowid = p.rowid');
            where.push('prompts_fts MATCH ?');
            binds.push(fts);
          }
        }

        const joinSql = joins.length ? ` ${joins.join(' ')}` : '';
        const countWhereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
        const countBinds = [...binds];

        if (cursor.includes('_')) {
          const sep = cursor.indexOf('_');
          const ts = Number(cursor.slice(0, sep));
          const cid = cursor.slice(sep + 1);
          if (Number.isFinite(ts) && cid) {
            where.push(tagOnly ? `(pt.updatedAt, pt.promptId) ${cursorOp} (?, ?)` : `(p.updatedAt, p.id) ${cursorOp} (?, ?)`);
            binds.push(ts, cid);
          }
        }

        const orderSql = tagOnly ? `ORDER BY pt.updatedAt ${dir}, pt.promptId ${dir}` : `ORDER BY p.updatedAt ${dir}, p.id ${dir}`;
        const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
        let limitSql = '';
        if (limit > 0) {
          if (cursor.includes('_')) {
            limitSql = ' LIMIT ?';
            binds.push(limit);
          } else {
            limitSql = ' LIMIT ? OFFSET ?';
            binds.push(limit, (page - 1) * limit);
          }
        }

        const sql = `SELECT ${LIST_COLS} FROM prompts p${joinSql}${whereSql} ${orderSql}${limitSql}`;
        const stmt = db.prepare(sql);
        const { results } = await (binds.length ? stmt.bind(...binds) : stmt).all();
        const items = results.map((r) => mapPromptRow(r));

        if (!withTotal) {
          return jsonResponse(items, 200, authed ? PRIVATE_CACHE : PUBLIC_CACHE);
        }

        let total = items.length;
        const activeFacets = (tag ? 1 : 0) + (category !== 'All' ? 1 : 0) + (author ? 1 : 0) + (topic ? 1 : 0);
        if (!q && activeFacets === 0) {
          total = (await getSiteMeta(db, authed)).totalPrompts;
        } else if (!q && activeFacets === 1) {
          const meta = await getSiteMeta(db, authed);
          if (category === 'Favorites') total = meta.favoritesCount;
          else if (category !== 'All') total = meta.categories.find((c) => c.name === category)?.count ?? 0;
          else if (tag) total = meta.tags.find((t) => t.name === tag)?.count ?? 0;
          else if (author) total = meta.authors.find((a) => a.name === author)?.count ?? 0;
          else if (topic) total = meta.topics.find((t) => t.name === topic)?.count ?? 0;
        } else {
          const cStmt = db.prepare(`SELECT COUNT(*) AS total FROM prompts p${joinSql}${countWhereSql}`);
          const cRow = await (countBinds.length ? cStmt.bind(...countBinds) : cStmt).first<{ total: number }>();
          total = Number(cRow?.total || 0);
        }

        return jsonResponse({ items, total }, 200, authed ? PRIVATE_CACHE : PUBLIC_CACHE);
      } catch (err) {
        console.error('GET /api/prompts error:', err);
        return jsonResponse({ error: 'Failed to load prompts' }, 500);
      }
    },
    authed
  );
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
    stmts.push(db.prepare('DELETE FROM site_cache'));

    await db.batch(stmts);
    purgeEdgeCache(context, [`/api/prompts/${encodeURIComponent(id)}`]);
    return jsonResponse({ success: true, id });
  } catch (err) {
    console.error('POST /api/prompts error:', err);
    return jsonResponse({ error: 'Failed to save prompt' }, 500);
  }
};
