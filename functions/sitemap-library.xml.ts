import { PagesContext, SitemapEntry, runSitemap } from '../server/cf';
import { getSiteMeta } from '../server/meta';

const ITEMS_PER_PAGE = 12;

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const meta = await getSiteMeta(context.env.DB, false);
    const totalPages = Math.ceil(meta.totalPrompts / ITEMS_PER_PAGE);
    const lastMod = new Date(meta.latestUpdatedAt || Date.now()).toISOString();
    const entries: SitemapEntry[] = [];
    for (let i = 2; i <= totalPages; i++) {
      entries.push({ loc: `${baseUrl}/?page=${i}`, lastmod: lastMod, changefreq: 'daily', priority: '0.8' });
    }
    return entries;
  });
