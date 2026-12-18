import { PagesContext, runSitemap } from '../server/cf';
import { getSiteMeta } from '../server/meta';

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const meta = await getSiteMeta(context.env.DB, false);
    return meta.authors.map((r) => ({
      loc: `${baseUrl}/?author=${encodeURIComponent(r.name)}`,
      lastmod: new Date(r.latest || Date.now()).toISOString(),
      changefreq: 'weekly',
      priority: '0.6',
    }));
  });
