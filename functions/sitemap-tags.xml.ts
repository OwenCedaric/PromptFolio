import { PagesContext, runSitemap } from '../server/cf';

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const { results } = await context.env.DB
      .prepare('SELECT tag, MAX(updatedAt) AS latest FROM prompt_tags WHERE isPublic = 1 GROUP BY tag')
      .all<{ tag: string; latest: number }>();

    return results.map((r) => ({
      loc: `${baseUrl}/?tag=${encodeURIComponent(r.tag)}`,
      lastmod: new Date(r.latest).toISOString(),
      changefreq: 'weekly',
      priority: '0.6',
    }));
  });
