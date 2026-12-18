import { PagesContext, getBaseUrl } from '../server/cf';

const CRAWLERS = [
  '*',
  'GPTBot',
  'ChatGPT-User',
  'PerplexityBot',
  'ClaudeBot',
  'Claude-Web',
  'Google-Extended',
  'Applebot-Extended',
  'Amazonbot',
  'Bytespider',
  'cohere-ai',
  'meta-externalagent',
  'facebookexternalhit',
];

const SITEMAPS = [
  'sitemap.xml',
  'sitemap-prompts.xml',
  'sitemap-categories.xml',
  'sitemap-topics.xml',
  'sitemap-authors.xml',
  'sitemap-tags.xml',
  'sitemap-library.xml',
  'sitemap-topic-directory.xml',
];

export const onRequestGet = async (context: PagesContext) => {
  const baseUrl = getBaseUrl(context);
  const rules = CRAWLERS.map((ua) =>
    ua === '*'
      ? `User-agent: *\nAllow: /\nAllow: /llms.txt\nAllow: /.well-known/llms.txt`
      : `User-agent: ${ua}\nAllow: /`
  ).join('\n\n');

  const body = `# Search Engine Optimization (SEO) & AI Generative Engine Optimization (GEO)\n${rules}\n\n# Sitemaps\n${SITEMAPS.map((s) => `Sitemap: ${baseUrl}/${s}`).join('\n')}\n`;

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
  });
};
