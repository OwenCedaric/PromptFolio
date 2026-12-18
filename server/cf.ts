export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; meta?: { changes?: number } }>;
  run(): Promise<{ meta?: { changes?: number } }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<Array<{ results: T[]; meta?: { changes?: number } }>>;
}

export interface Env {
  DB: D1Database;
  SITE_PASSWORD?: string;
  SITE_URL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

export interface PagesContext {
  request: Request;
  env: Env;
  params: Record<string, string>;
  waitUntil?: (promise: Promise<unknown>) => void;
}

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
}

const encoder = new TextEncoder();
export const PUBLIC_CACHE = 'public, max-age=60, s-maxage=300, stale-while-revalidate=300';
export const PRIVATE_CACHE = 'private, no-cache, no-store, must-revalidate';

function getDefaultCache(): Cache | null {
  try {
    const g = globalThis as unknown as { caches?: { default?: Cache } };
    return g.caches?.default ?? null;
  } catch {
    return null;
  }
}

/** Serves public GET responses from Cloudflare PoP Edge Cache to eliminate repeat D1 reads. */
export async function withEdgeCache(
  context: PagesContext,
  sMaxAgeSeconds: number,
  produce: () => Promise<Response>,
  bypass = false
): Promise<Response> {
  if (bypass || context.request.method !== 'GET' || context.request.headers.has('Authorization')) {
    return produce();
  }
  const cache = getDefaultCache();
  if (!cache) return produce();

  const cacheKey = new Request(context.request.url, { method: 'GET' });
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch {
    // Fall back cleanly if Cache API rejects the request key
  }

  const res = await produce();
  if (res.status === 200) {
    const headers = new Headers(res.headers);
    if (!headers.has('Cache-Control') || headers.get('Cache-Control')!.includes('public')) {
      headers.set('Cache-Control', `public, max-age=${Math.min(60, sMaxAgeSeconds)}, s-maxage=${sMaxAgeSeconds}, stale-while-revalidate=300`);
    }
    const cachedRes = new Response(res.body, { status: res.status, headers });
    const putTask = cache.put(cacheKey, cachedRes.clone()).catch(() => {});
    if (context.waitUntil) context.waitUntil(putTask);
    else await putTask;
    return cachedRes;
  }
  return res;
}

const HOT_CACHE_PATHS = [
  '/api/meta',
  '/api/prompts',
  '/api/prompts?limit=12&page=1&withTotal=1',
  '/api/prompts?limit=12&page=1&sort=newest&withTotal=1',
  '/llms.txt',
  '/.well-known/llms.txt',
  '/sitemap.xml',
  '/sitemap-library.xml',
  '/sitemap-categories.xml',
  '/sitemap-authors.xml',
  '/sitemap-tags.xml',
  '/sitemap-topics.xml',
  '/sitemap-topic-directory.xml',
  '/sitemap-prompts.xml?page=1',
];

/** Best-effort PoP Edge Cache invalidation on writes. */
export function purgeEdgeCache(context: PagesContext, extraPaths: string[] = []): void {
  const cache = getDefaultCache();
  if (!cache) return;
  const origin = new URL(context.request.url).origin;
  const tasks = [...HOT_CACHE_PATHS, ...extraPaths].map((p) =>
    cache.delete(new Request(`${origin}${p}`, { method: 'GET' })).catch(() => false)
  );
  const done = Promise.allSettled(tasks);
  if (context.waitUntil) context.waitUntil(done);
}

export function jsonResponse(data: unknown, status = 200, cacheControl?: string): Response {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cacheControl) headers['Cache-Control'] = cacheControl;
  return new Response(JSON.stringify(data), { status, headers });
}

export function xmlResponse(body: string, maxAge = 3600): Response {
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': `public, max-age=${maxAge}` } });
}

export function getBaseUrl(context: PagesContext): string {
  const url = new URL(context.request.url);
  const configured = context.env.SITE_URL?.trim();
  return (configured && !configured.startsWith('${') ? configured : `${url.protocol}//${url.host}`).replace(/\/+$/, '');
}

/** Constant-time bearer comparison to prevent timing side-channels. */
export function isAuthorized(context: PagesContext): boolean {
  const expected = context.env.SITE_PASSWORD;
  if (!expected || expected.startsWith('${')) return false;
  const match = /^Bearer\s+(.+)$/i.exec(context.request.headers.get('Authorization') || '');
  if (!match) return false;
  const a = encoder.encode(match[1]), b = encoder.encode(expected);
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export const requireAuth = (context: PagesContext): Response | null =>
  isAuthorized(context) ? null : jsonResponse({ error: 'Unauthorized' }, 401);

export async function parseJsonBody<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? (body as T) : null;
  } catch {
    return null;
  }
}

export function safeJsonArray<T = string>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const mapPromptRow = (row: Record<string, unknown>, versions: unknown[] = []) => ({
  id: String(row.id),
  title: String(row.title || ''),
  description: String(row.description || ''),
  imageUrl: String(row.imageUrl || ''),
  category: String(row.category || 'Other'),
  tags: safeJsonArray<string>(row.tags),
  status: String(row.status || 'PUBLISHED'),
  copyright: String(row.copyright || 'None / Unspecified'),
  author: (row.author as string | null) || undefined,
  topic: (row.topic as string | null) || undefined,
  currentVersionId: String(row.currentVersionId || ''),
  currentContent: String(row.currentContent ?? ''),
  versionCount: Number(row.versionCount ?? (versions.length || 1)),
  versions,
  updatedAt: Number(row.updatedAt || 0),
  isFavorite: row.isFavorite === 1 || row.isFavorite === true,
});

export const escapeXml = (str: string): string =>
  str.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));

export function renderUrlSet(entries: SitemapEntry[]): string {
  const body = entries
    .map((e) => `<url><loc>${escapeXml(e.loc)}</loc>${e.lastmod ? `<lastmod>${escapeXml(e.lastmod)}</lastmod>` : ''}${e.changefreq ? `<changefreq>${e.changefreq}</changefreq>` : ''}${e.priority ? `<priority>${e.priority}</priority>` : ''}</url>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`;
}

export async function runSitemap(context: PagesContext, buildEntries: (baseUrl: string) => Promise<SitemapEntry[]>): Promise<Response> {
  return withEdgeCache(context, 3600, async () => {
    try {
      return xmlResponse(renderUrlSet(await buildEntries(getBaseUrl(context))));
    } catch (err) {
      console.error('Sitemap generation error:', err);
      return xmlResponse(renderUrlSet([]), 60);
    }
  });
}
