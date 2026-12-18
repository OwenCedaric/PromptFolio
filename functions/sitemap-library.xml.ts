import { PagesContext, SitemapEntry, queryPublicStats, runSitemap } from '../server/cf';

const ITEMS_PER_PAGE = 12;

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const { total, lastMod } = await queryPublicStats(context.env.DB);
    const totalPages = Math.ceil(total / ITEMS_PER_PAGE);
    const entries: SitemapEntry[] = [];
    for (let i = 2; i <= totalPages; i++) {
      entries.push({ loc: `${baseUrl}/?page=${i}`, lastmod: lastMod, changefreq: 'daily', priority: '0.8' });
    }
    return entries;
  });
