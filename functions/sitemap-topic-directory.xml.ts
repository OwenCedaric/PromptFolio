import { PagesContext, SitemapEntry, runSitemap } from '../server/cf';

const ITEMS_PER_PAGE = 12;

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const row = await context.env.DB
      .prepare(
        "SELECT COUNT(DISTINCT topic) AS total, MAX(updatedAt) AS latest FROM prompts WHERE status != 'PRIVATE' AND topic IS NOT NULL AND topic != ''"
      )
      .first<{ total: number; latest: number | null }>();

    const totalPages = Math.ceil(Number(row?.total || 0) / ITEMS_PER_PAGE);
    const lastMod = new Date(row?.latest || Date.now()).toISOString();

    const entries: SitemapEntry[] = [{ loc: `${baseUrl}/?view=topics`, lastmod: lastMod, changefreq: 'daily', priority: '0.7' }];
    for (let i = 2; i <= totalPages; i++) {
      entries.push({ loc: `${baseUrl}/?view=topics&page=${i}`, lastmod: lastMod, changefreq: 'weekly', priority: '0.6' });
    }
    return entries;
  });
