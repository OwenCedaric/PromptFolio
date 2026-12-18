import {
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

export const onRequestGet = (context: PagesContext) => {
  const id = context.params.id?.trim();
  if (!id) return Promise.resolve(jsonResponse({ error: 'Missing ID' }, 400));

  const authed = isAuthorized(context);
  return withEdgeCache(
    context,
    300,
    async () => {
      try {
        const db = context.env.DB;
        const [promptRes, versionsRes] = await db.batch([
          db.prepare('SELECT * FROM prompts WHERE id = ? LIMIT 1').bind(id),
          db.prepare('SELECT id, content, note, createdAt FROM prompt_versions WHERE promptId = ? ORDER BY createdAt ASC').bind(id),
        ]);

        const row = promptRes.results[0];
        if (!row || (row.status === 'PRIVATE' && !authed)) {
          return jsonResponse({ error: 'Not found' }, 404);
        }

        const prompt = mapPromptRow(row, versionsRes.results);
        return jsonResponse(prompt, 200, authed || row.status === 'PRIVATE' ? PRIVATE_CACHE : PUBLIC_CACHE);
      } catch (err) {
        console.error('GET /api/prompts/[id] error:', err);
        return jsonResponse({ error: 'Failed to load prompt' }, 500);
      }
    },
    authed
  );
};

export const onRequestPatch = async (context: PagesContext) => {
  const authError = requireAuth(context);
  if (authError) return authError;

  const id = context.params.id?.trim();
  if (!id) return jsonResponse({ error: 'Missing ID' }, 400);

  const body = await parseJsonBody<{ isFavorite?: boolean }>(context.request);
  if (!body || typeof body.isFavorite !== 'boolean') {
    return jsonResponse({ error: 'isFavorite boolean required' }, 400);
  }

  try {
    const db = context.env.DB;
    const results = await db.batch([
      db.prepare('UPDATE prompts SET isFavorite = ? WHERE id = ?').bind(body.isFavorite ? 1 : 0, id),
      db.prepare('DELETE FROM site_cache'),
    ]);

    if ((results[0]?.meta?.changes ?? 0) === 0) {
      return jsonResponse({ error: 'Not found' }, 404);
    }
    purgeEdgeCache(context, [`/api/prompts/${encodeURIComponent(id)}`]);
    return jsonResponse({ success: true, isFavorite: body.isFavorite });
  } catch (err) {
    console.error('PATCH /api/prompts/[id] error:', err);
    return jsonResponse({ error: 'Failed to update prompt' }, 500);
  }
};

export const onRequestDelete = async (context: PagesContext) => {
  const authError = requireAuth(context);
  if (authError) return authError;

  const id = context.params.id?.trim();
  if (!id) return jsonResponse({ error: 'Missing ID' }, 400);

  try {
    const db = context.env.DB;
    const results = await db.batch([
      db
        .prepare(
          "INSERT INTO prompts_fts(prompts_fts, rowid, title, description, currentContent, tags, author, topic, category) SELECT 'delete', rowid, title, description, currentContent, tags, COALESCE(author,''), COALESCE(topic,''), category FROM prompts WHERE id = ?"
        )
        .bind(id),
      db.prepare('DELETE FROM prompt_versions WHERE promptId = ?').bind(id),
      db.prepare('DELETE FROM prompt_tags WHERE promptId = ?').bind(id),
      db.prepare('DELETE FROM prompts WHERE id = ?').bind(id),
      db.prepare('DELETE FROM site_cache'),
    ]);

    if ((results[3]?.meta?.changes ?? 0) === 0) {
      return jsonResponse({ error: 'Not found' }, 404);
    }
    purgeEdgeCache(context, [`/api/prompts/${encodeURIComponent(id)}`]);
    return jsonResponse({ success: true });
  } catch (err) {
    console.error('DELETE /api/prompts/[id] error:', err);
    return jsonResponse({ error: 'Failed to delete prompt' }, 500);
  }
};
