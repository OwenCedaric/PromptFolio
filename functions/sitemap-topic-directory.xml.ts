import { PagesContext, SitemapEntry, runSitemap } from '../server/cf';
import { getSiteMeta } from '../server/meta';

const ITEMS_PER_PAGE = 12;

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const meta = await getSiteMeta(context.env.DB, false);
    const totalPages = Math.ceil(meta.topics.length / ITEMS_PER_PAGE);
    const latestTopic = meta.topics.reduce((m, t) => Math.max(m, t.latest || 0), 0);
    const lastMod = new Date(latestTopic || meta.latestUpdatedAt || Date.now()).toISOString();

    const entries: SitemapEntry[] = [{ loc: `${baseUrl}/?view=topics`, lastmod: lastMod, changefreq: 'daily', priority: '0.7' }];
    for (let i = 2; i <= totalPages; i++) {
      entries.push({ loc: `${baseUrl}/?view=topics&page=${i}`, lastmod: lastMod, changefreq: 'weekly', priority: '0.6' });
    }
    return entries;
  });
