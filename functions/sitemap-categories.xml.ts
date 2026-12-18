import { PagesContext, runSitemap } from '../server/cf';

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const { results } = await context.env.DB
      .prepare("SELECT category, MAX(updatedAt) AS latest FROM prompts WHERE status != 'PRIVATE' GROUP BY category")
      .all<{ category: string; latest: number }>();

    return results.map((r) => ({
      loc: `${baseUrl}/?category=${encodeURIComponent(r.category)}`,
      lastmod: new Date(r.latest).toISOString(),
      changefreq: 'weekly',
      priority: '0.6',
    }));
  });
