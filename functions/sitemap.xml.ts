import { PagesContext, escapeXml, getBaseUrl, withEdgeCache, xmlResponse } from '../server/cf';
import { getSiteMeta } from '../server/meta';

const BATCH_SIZE = 500;
const STATIC_SITEMAPS = [
  'sitemap-library.xml',
  'sitemap-topic-directory.xml',
  'sitemap-topics.xml',
  'sitemap-categories.xml',
  'sitemap-tags.xml',
  'sitemap-authors.xml',
];

export const onRequestGet = (context: PagesContext) =>
  withEdgeCache(context, 3600, async () => {
    const baseUrl = getBaseUrl(context);
    let lastMod = new Date().toISOString();
    let totalPrompts = 0;

    try {
      const meta = await getSiteMeta(context.env.DB, false);
      totalPrompts = meta.totalPrompts;
      lastMod = new Date(meta.latestUpdatedAt || Date.now()).toISOString();
    } catch (err) {
      console.error('Error fetching sitemap index data:', err);
    }

    const totalPages = Math.max(1, Math.ceil(totalPrompts / BATCH_SIZE));
    const items: string[] = [];
    for (let i = 1; i <= totalPages; i++) {
      items.push(`<sitemap><loc>${escapeXml(`${baseUrl}/sitemap-prompts.xml?page=${i}`)}</loc><lastmod>${lastMod}</lastmod></sitemap>`);
    }
    for (const name of STATIC_SITEMAPS) {
      items.push(`<sitemap><loc>${escapeXml(`${baseUrl}/${name}`)}</loc><lastmod>${lastMod}</lastmod></sitemap>`);
    }

    return xmlResponse(
      `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items.join('')}</sitemapindex>`
    );
  });
