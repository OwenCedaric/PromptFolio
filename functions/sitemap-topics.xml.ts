import { PagesContext, runSitemap } from '../server/cf';

export const onRequestGet = (context: PagesContext) =>
  runSitemap(context, async (baseUrl) => {
    const { results } = await context.env.DB
      .prepare(
        "SELECT topic, MAX(updatedAt) AS latest FROM prompts WHERE status != 'PRIVATE' AND topic IS NOT NULL AND topic != '' GROUP BY topic"
      )
      .all<{ topic: string; latest: number }>();

    return results.map((r) => ({
      loc: `${baseUrl}/?topic=${encodeURIComponent(r.topic)}`,
      lastmod: new Date(r.latest).toISOString(),
      changefreq: 'weekly',
      priority: '0.7',
    }));
  });
