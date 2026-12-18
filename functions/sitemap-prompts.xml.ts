import { PagesContext, SitemapEntry, runSitemap } from '../server/cf';

const LIMIT = 500;

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const url = new URL(context.request.url);
    const after = url.searchParams.get('after')?.trim() || '';
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);

    let results: Array<{ id: string; updatedAt: number }>;
    if (after && after.includes('_')) {
      const sep = after.indexOf('_');
      const ts = Number(after.slice(0, sep));
      const cid = after.slice(sep + 1);
      const res = await context.env.DB
        .prepare(
          "SELECT id, updatedAt FROM prompts WHERE status != 'PRIVATE' AND (updatedAt, id) < (?, ?) ORDER BY updatedAt DESC, id DESC LIMIT ?"
        )
        .bind(Number.isFinite(ts) ? ts : Date.now(), cid, LIMIT)
        .all<{ id: string; updatedAt: number }>();
      results = res.results;
    } else {
      const offset = (page - 1) * LIMIT;
      const res = await context.env.DB
        .prepare("SELECT id, updatedAt FROM prompts WHERE status != 'PRIVATE' ORDER BY updatedAt DESC, id DESC LIMIT ? OFFSET ?")
        .bind(LIMIT, offset)
        .all<{ id: string; updatedAt: number }>();
      results = res.results;
    }

    const entries: SitemapEntry[] = [];
    if (page === 1 && !after) {
      const homeLastMod = results[0]?.updatedAt ? new Date(results[0].updatedAt).toISOString() : new Date().toISOString();
      entries.push({ loc: `${baseUrl}/`, lastmod: homeLastMod, changefreq: 'daily', priority: '1.0' });
    }

    for (const row of results) {
      entries.push({
        loc: `${baseUrl}/?id=${encodeURIComponent(row.id)}`,
        lastmod: new Date(row.updatedAt).toISOString(),
        changefreq: 'weekly',
        priority: '0.8',
      });
    }
    return entries;
  });
