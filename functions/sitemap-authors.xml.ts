import { PagesContext, runSitemap } from '../server/cf';

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const { results } = await context.env.DB
      .prepare(
        "SELECT author, MAX(updatedAt) AS latest FROM prompts WHERE status != 'PRIVATE' AND author IS NOT NULL AND author != '' GROUP BY author"
      )
      .all<{ author: string; latest: number }>();

    return results.map((r) => ({
      loc: `${baseUrl}/?author=${encodeURIComponent(r.author)}`,
      lastmod: new Date(r.latest).toISOString(),
      changefreq: 'weekly',
      priority: '0.6',
    }));
  });
