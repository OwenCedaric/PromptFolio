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
}

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
}

const encoder = new TextEncoder();
export const PUBLIC_CACHE = 'public, max-age=60, s-maxage=60, stale-while-revalidate=300';
export const PRIVATE_CACHE = 'private, no-cache, no-store, must-revalidate';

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

export async function queryPublicStats(db: D1Database): Promise<{ total: number; lastMod: string }> {
  const row = await db.prepare("SELECT COUNT(*) AS total, MAX(updatedAt) AS latest FROM prompts WHERE status != 'PRIVATE'").first<{ total: number; latest: number | null }>();
  return { total: Number(row?.total || 0), lastMod: new Date(row?.latest || Date.now()).toISOString() };
}

export async function runSitemap(context: PagesContext, buildEntries: (baseUrl: string) => Promise<SitemapEntry[]>): Promise<Response> {
  try {
    return xmlResponse(renderUrlSet(await buildEntries(getBaseUrl(context))));
  } catch (err) {
    console.error('Sitemap generation error:', err);
    return xmlResponse(renderUrlSet([]), 60);
  }
}
