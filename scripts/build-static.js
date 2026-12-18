const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { Marked } = require('marked');
const MiniSearch = require('minisearch');

const DIST = path.join(__dirname, '../dist-static');
const DB_NAME = process.env.DB_NAME || 'DB';
const PER_PAGE = 12;

const SITE_URL = (() => {
  let u = process.env.SITE_URL;
  const wr = path.join(__dirname, '../wrangler.toml');
  if (!u && fs.existsSync(wr)) {
    const m = fs.readFileSync(wr, 'utf8').match(/SITE_URL\s*=\s*["']([^"']+)["']/);
    if (m && !m[1].startsWith('${')) u = m[1];
  }
  return (u || 'http://localhost').replace(/\/+$/, '');
})();

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escXml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const safeUrl = (u) => {
  if (!u) return false;
  if (u.startsWith('/') || u.startsWith('#')) return true;
  try { const p = new URL(u); return p.protocol === 'https:' || p.protocol === 'http:'; } catch { return false; }
};
const slug = (s) => String(s || '').trim().replace(/\s+/g, '-');
const urlPath = (s) => encodeURIComponent(slug(s));
const imgUrl = (u, w) => (!u ? '' : u.startsWith('data:image/') || u.endsWith('.svg') || u.startsWith('/') || u.endsWith('.avif') || u.endsWith('.webp') ? u : safeUrl(u) ? `https://wsrv.nl/?${new URLSearchParams({ url: u, w: String(w), q: '70', output: 'webp', il: '' })}` : '');

const md = new Marked();
md.use({
  renderer: {
    html: ({ text }) => esc(text),
    link({ href, title, tokens }) {
      return `<a href="${safeUrl(href) ? esc(href) : '#'}"${title ? ` title="${esc(title)}"` : ''} target="_blank" rel="noopener noreferrer">${this.parser.parseInline(tokens)}</a>`;
    },
    image: ({ href, title, text }) => {
      const s = imgUrl(href, 1200);
      return s ? `<img src="${esc(s)}" alt="${esc(text || '')}"${title ? ` title="${esc(title)}"` : ''} loading="lazy" decoding="async" />` : '';
    },
  },
});

const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
const tokenize = (t) => (!t ? [] : seg ? Array.from(seg.segment(t), (x) => x.segment.trim()).filter(Boolean) : t.split(/\s+/).filter(Boolean));

const pageRange = (cur, tot) => {
  if (tot <= 7) return Array.from({ length: tot }, (_, i) => i + 1);
  const l = Math.max(cur - 1, 1), r = Math.min(cur + 1, tot);
  if (l <= 2 && r < tot - 2) return [1, 2, 3, 4, 5, '...', tot];
  if (l > 2 && r >= tot - 2) return [1, '...', tot - 4, tot - 3, tot - 2, tot - 1, tot];
  return [1, '...', l, cur, r, '...', tot];
};

const renderPagination = (cur, tot, base) => {
  if (tot <= 1) return '';
  const href = (p) => (base === '/' ? (p === 1 ? '/' : `/page/${p}.html`) : p === 1 ? base : `${base}${p}.html`);
  const nums = pageRange(cur, tot).map((x) => x === '...' ? '<span class="w-8 text-center text-xs text-zinc-400">...</span>' : `<a href="${href(x)}" class="w-8 h-8 flex items-center justify-center rounded-lg text-xs font-medium ${x === cur ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100'}">${x}</a>`).join('');
  return `<div id="pagination-container" class="flex flex-wrap justify-center items-center gap-1 py-6 mt-auto w-full"><a ${cur === 1 ? '' : `href="${href(cur - 1)}"`} class="p-2 rounded-lg text-zinc-500 ${cur === 1 ? 'opacity-30' : ''}" aria-label="Previous"><i class="ri-arrow-left-s-line text-xl"></i></a>${nums}<a ${cur === tot ? '' : `href="${href(cur + 1)}"`} class="p-2 rounded-lg text-zinc-500 ${cur === tot ? 'opacity-30' : ''}" aria-label="Next"><i class="ri-arrow-right-s-line text-xl"></i></a></div>`;
};

const headHtml = ({ title = 'PromptFolio', description = 'Discover, manage, version, and optimize AI prompts.', canonical = '', ogType = 'website', ogImage = '', keywords = 'prompt engineering, AI prompts', author = 'PromptFolio', dateIso = '', jsonLd = null }) => {
  const fullTitle = esc(title.includes('PromptFolio') ? title : `${title} | PromptFolio`);
  const d = esc(description.replace(/\s+/g, ' ').trim());
  const img = esc(ogImage || `${SITE_URL}/favicon.svg`);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${fullTitle}</title><meta name="description" content="${d}"><meta name="keywords" content="${esc(keywords)}"><meta name="author" content="${esc(author)}"><meta name="robots" content="index,follow">${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}<meta property="og:type" content="${esc(ogType)}"><meta property="og:title" content="${fullTitle}"><meta property="og:description" content="${d}"><meta property="og:image" content="${img}"><meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">${dateIso ? `<meta property="article:modified_time" content="${esc(dateIso)}">` : ''}<link rel="alternate" type="text/markdown" title="LLMs.txt" href="/llms.txt"><link rel="sitemap" type="application/xml" href="/sitemap.xml">${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}<link href="/style.css" rel="stylesheet"><link href="/fonts.css" rel="stylesheet"><link href="https://cdn.jsdelivr.net/npm/remixicon@4.8.0/fonts/remixicon.css" rel="stylesheet"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><style>body{font-family:'Inter',sans-serif}.font-serif{font-family:'Noto Serif SC',serif}.stroke-text{-webkit-text-stroke:1px currentColor;color:transparent}</style><script src="https://cdn.jsdelivr.net/npm/minisearch@7.2.0/dist/umd/index.min.js"></script><script>(function(){try{var t=localStorage.getItem('pf_theme'),d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||(!t&&d)){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}}catch(e){}})();</script><script src="/client.js" defer></script></head><body class="bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 antialiased overflow-hidden h-dvh w-full">`;
};

const sidebarCache = new Map();
const getSidebar = (view, selCat, cats) => {
  const key = `${view}:${selCat}`;
  if (sidebarCache.has(key)) return sidebarCache.get(key);
  const link = (href, icon, label, active) => `<a href="${href}" class="w-full flex items-center gap-3 px-3 py-3 text-sm rounded-lg min-h-[44px] ${active ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white font-medium' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'}"><i class="${icon} text-xl"></i><span>${label}</span></a>`;
  const catLinks = cats.map((c) => `<a href="/category/${urlPath(c)}/" class="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg min-h-[44px] ${view === 'library' && selCat === c ? 'bg-zinc-50 dark:bg-zinc-800/50 font-medium' : 'text-zinc-600 dark:text-zinc-400'}"><span class="w-1.5 h-1.5 rounded-full ${view === 'library' && selCat === c ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-300 dark:bg-zinc-700'}"></span><span class="truncate">${esc(c)}</span></a>`).join('');
  const html = `<div class="js-sidebar-overlay hidden fixed inset-0 z-40 bg-black/50 md:hidden"></div><aside class="js-sidebar fixed md:relative z-50 flex flex-col h-full bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 transition-transform -translate-x-full md:translate-x-0 w-64"><div class="h-20 flex items-center px-6 shrink-0"><a href="/" class="flex items-center gap-3"><div class="w-8 h-8 bg-current" style="mask:url(/favicon.svg) center/contain no-repeat;-webkit-mask:url(/favicon.svg) center/contain no-repeat"></div><span class="text-lg font-bold">PromptFolio</span></a><button class="js-sidebar-close md:hidden ml-auto p-2" aria-label="Close"><i class="ri-close-line text-2xl"></i></button></div><div class="flex-1 px-3 overflow-y-auto no-scrollbar"><nav class="space-y-1">${link('/', 'ri-apps-2-line', 'All Prompts', view === 'library' && selCat === 'All')}${link('/topics/', 'ri-book-open-line', 'Topics', view === 'topics')}${link('/favorites/', 'ri-star-line', 'Favorites', view === 'library' && selCat === 'Favorites')}</nav><div class="mt-8"><div class="mb-3 px-3 text-xs font-bold text-zinc-500 uppercase tracking-wider">Collections</div><nav class="space-y-0.5">${catLinks}</nav></div></div><div class="p-4 border-t border-zinc-100 dark:border-zinc-800"><button class="js-theme-toggle flex items-center gap-3 text-zinc-600 dark:text-zinc-400 p-2 w-full"><i class="ri-moon-line dark:hidden text-xl"></i><i class="ri-sun-line hidden dark:block text-xl"></i><span class="text-sm font-medium">Switch Theme</span></button></div></aside>`;
  sidebarCache.set(key, html);
  return html;
};

const wrapLayout = (body, sidebar, title) => `<div id="root" class="h-full w-full overflow-hidden flex flex-col md:flex-row">${sidebar}<div class="flex-1 flex flex-col h-full overflow-hidden relative w-full"><div class="md:hidden h-14 border-b border-zinc-200 dark:border-zinc-800 flex items-center px-4 bg-white dark:bg-zinc-900 shrink-0"><button class="js-sidebar-open p-2 -ml-2" aria-label="Open"><i class="ri-menu-line text-xl"></i></button><span class="ml-3 font-bold truncate">${esc(title)}</span></div><main class="flex-1 overflow-y-auto no-scrollbar bg-zinc-50 dark:bg-zinc-950 w-full">${body}</main></div></div></body></html>`;

const cardHtml = (p) => {
  const thumb = p.imageUrl ? imgUrl(p.imageUrl, 400) : '';
  return `<a href="/p/${encodeURIComponent(p.id)}.html" class="block group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 transition-colors flex flex-col h-[280px] p-5 relative rounded-2xl overflow-hidden" style="content-visibility:auto;contain-intrinsic-size:280px"><div class="hidden sm:block absolute -bottom-6 -right-2 text-[80px] font-bold text-zinc-100 dark:text-zinc-800 leading-none select-none">${p.status === 'DRAFT' ? '<i class="ri-edit-line"></i>' : `v${p.versionCount}`}</div><div class="relative z-10 flex flex-col h-full"><div class="flex justify-between items-start mb-3 shrink-0"><span class="text-xs font-bold uppercase text-zinc-500 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800">${esc(p.category)}</span>${p.isFavorite ? '<i class="ri-star-fill"></i>' : ''}</div><h3 class="text-base font-bold mb-2 line-clamp-1 shrink-0">${esc(p.title)}</h3>${thumb ? `<div class="w-full h-32 mb-3 shrink-0 rounded-lg overflow-hidden bg-zinc-100 dark:bg-zinc-800"><img src="${esc(thumb)}" alt="${esc(p.title)}" class="w-full h-full object-cover" loading="lazy"></div>` : ''}<div class="flex-1 overflow-hidden relative mb-3 min-h-0"><p class="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-wrap">${esc(p.currentContent)}</p><div class="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white dark:from-zinc-900 to-transparent"></div></div><div class="flex flex-wrap gap-2 mt-auto h-7 overflow-hidden shrink-0">${p.tags.map((t) => `<span class="text-xs text-zinc-500 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded">#${esc(t)}</span>`).join('')}</div></div></a>`;
};

if (fs.existsSync(DIST)) fs.rmSync(DIST, { recursive: true, force: true });
['p', 'topic', 'category', 'tag', 'author', 'page', 'fonts', 'sitemaps', 'favorites', 'topics', '.well-known'].forEach((d) => fs.mkdirSync(path.join(DIST, d), { recursive: true }));
execSync('npm run build:css', { stdio: 'inherit' });

[
  ['node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2', 'inter-400.woff2'],
  ['node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2', 'inter-500.woff2'],
  ['node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2', 'inter-600.woff2'],
  ['node_modules/@fontsource/inter/files/inter-latin-800-normal.woff2', 'inter-800.woff2'],
  ['node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2', 'jetbrains-mono-400.woff2'],
].forEach(([s, d]) => { const full = path.join(__dirname, '..', s); if (fs.existsSync(full)) fs.copyFileSync(full, path.join(DIST, 'fonts', d)); });

if (fs.existsSync(path.join(__dirname, '../favicon.svg'))) fs.copyFileSync(path.join(__dirname, '../favicon.svg'), path.join(DIST, 'favicon.svg'));
fs.writeFileSync(path.join(DIST, 'fonts.css'), [400, 500, 600, 800].map((w) => `@font-face{font-family:'Inter';font-weight:${w};src:url('/fonts/inter-${w}.woff2') format('woff2');font-display:swap}`).join('\n') + "\n@font-face{font-family:'JetBrains Mono';font-weight:400;src:url('/fonts/jetbrains-mono-400.woff2') format('woff2');font-display:swap}");
fs.copyFileSync(path.join(__dirname, 'static-client.js'), path.join(DIST, 'client.js'));

const raw = execSync(`npx wrangler d1 execute ${DB_NAME} --remote --command "SELECT id, title, description, imageUrl, category, tags, status, copyright, author, topic, currentVersionId, currentContent, versionCount, updatedAt, isFavorite FROM prompts WHERE status != 'PRIVATE' ORDER BY updatedAt DESC, id DESC" --json`, { encoding: 'utf8' });
const prompts = (JSON.parse(raw.slice(raw.indexOf('[')))?.[0]?.results || []).map((r) => {
  let tags = [];
  try { tags = Array.isArray(r.tags) ? r.tags : JSON.parse(r.tags || '[]'); } catch {}
  return { ...r, tags: Array.isArray(tags) ? tags : [], currentContent: r.currentContent || '', versionCount: Number(r.versionCount || 1), isFavorite: r.isFavorite === 1 };
});

// Single O(N) facet grouping pass
const byCategory = new Map(), byTag = new Map(), byAuthor = new Map(), byTopic = new Map(), favorites = [];
const push = (m, k, v) => { if (k) { let a = m.get(k); if (!a) m.set(k, (a = [])); a.push(v); } };
for (const p of prompts) {
  if (p.isFavorite) favorites.push(p);
  push(byCategory, p.category, p); push(byAuthor, p.author, p); push(byTopic, p.topic, p);
  for (const t of p.tags) push(byTag, t, p);
}
const cats = Array.from(byCategory.keys());
const topics = Array.from(byTopic.entries()).map(([name, list]) => ({ name, list, count: list.length, previewImage: list.find((x) => x.imageUrl)?.imageUrl })).sort((a, b) => a.name.localeCompare(b.name));

function writeGrid(title, items, type, name, outDir) {
  const totalPages = Math.max(1, Math.ceil(items.length / PER_PAGE));
  const sb = getSidebar('library', type === 'category' ? name : type === 'favorites' ? 'Favorites' : 'All', cats);
  fs.mkdirSync(outDir, { recursive: true });
  const base = type === 'index' ? '/' : type === 'favorites' ? '/favorites/' : `/${type}/${urlPath(name)}/`;
  for (let p = 1; p <= totalPages; p++) {
    const slice = items.slice((p - 1) * PER_PAGE, p * PER_PAGE);
    const canonical = type === 'index' ? (p > 1 ? `${SITE_URL}/page/${p}.html` : `${SITE_URL}/`) : `${SITE_URL}${base}${p > 1 ? `${p}.html` : ''}`;
    const body = `<div class="sticky top-0 z-20 bg-zinc-50/95 dark:bg-zinc-950/95 border-b border-zinc-200/50 dark:border-zinc-800/50 px-6 md:px-10 py-4 flex items-center justify-between gap-4"><div class="hidden md:flex flex-col"><h1 class="text-lg font-bold">${esc(title)}</h1><span class="text-xs text-zinc-500">Showing ${items.length} prompts</span></div><div class="relative w-full md:w-80"><i class="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"></i><input type="text" id="site-search" placeholder="Search prompts..." class="w-full pl-9 pr-8 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm outline-none"><button id="search-clear" class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400" aria-label="Clear"><i class="ri-close-circle-line"></i></button></div></div><div class="flex-1 overflow-y-auto px-6 md:px-10 pb-24 pt-6"><div id="static-content-grid"><div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">${slice.map(cardHtml).join('')}</div>${renderPagination(p, totalPages, base)}</div><div id="search-results-grid" class="hidden grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6 mb-8 mt-4"></div></div>`;
    const out = type === 'index' && p > 1 ? path.join(DIST, `page/${p}.html`) : path.join(outDir, p === 1 ? 'index.html' : `${p}.html`);
    fs.writeFileSync(out, headHtml({ title, canonical, jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: canonical } }) + wrapLayout(body, sb, title));
  }
}

writeGrid('All Prompts', prompts, 'index', 'home', DIST);
writeGrid('Favorites', favorites, 'favorites', 'Favorites', path.join(DIST, 'favorites'));
for (const [k, v] of byCategory) writeGrid(k, v, 'category', k, path.join(DIST, 'category', slug(k)));
for (const [k, v] of byTag) writeGrid(`#${k}`, v, 'tag', k, path.join(DIST, 'tag', slug(k)));
for (const [k, v] of byAuthor) writeGrid(`Prompts by ${k}`, v, 'author', k, path.join(DIST, 'author', slug(k)));

const totalTopicPages = Math.max(1, Math.ceil(topics.length / PER_PAGE));
const tSidebar = getSidebar('topics', 'All', cats);
for (let p = 1; p <= totalTopicPages; p++) {
  const slice = topics.slice((p - 1) * PER_PAGE, p * PER_PAGE);
  const grid = slice.map((t) => `<a href="/topic/${urlPath(t.name)}/" class="group relative block aspect-[4/3] md:aspect-[16/9] lg:aspect-[3/4] rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-800">${t.previewImage ? `<img src="${esc(imgUrl(t.previewImage, 600))}" alt="${esc(t.name)}" class="absolute inset-0 w-full h-full object-cover" loading="lazy">` : ''}<div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-6 flex flex-col justify-end"><h3 class="text-2xl font-serif text-white mb-2">${esc(t.name)}</h3><span class="text-sm text-white/80 bg-white/10 px-3 py-1 rounded-full w-fit">${t.count} Prompts</span></div></a>`).join('');
  const body = `<div class="p-6 md:p-10 max-w-7xl mx-auto"><h1 class="text-3xl font-bold mb-2">Topics</h1><p class="text-zinc-500 mb-8">Curated collections grouped by theme.</p><div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">${grid || '<p class="text-zinc-400">No Topics Found</p>'}</div>${renderPagination(p, totalTopicPages, '/topics/')}</div>`;
  fs.writeFileSync(path.join(DIST, 'topics', p === 1 ? 'index.html' : `${p}.html`), headHtml({ title: p === 1 ? 'Topics' : `Topics (Page ${p})`, canonical: p === 1 ? `${SITE_URL}/topics/` : `${SITE_URL}/topics/${p}.html` }) + wrapLayout(body, tSidebar, 'Topics'));
}

const SHAPES = ['rounded-tl-[4rem] rounded-br-[4rem]', 'rounded-tr-[4rem] rounded-bl-[4rem]', 'rounded-l-[4rem]', 'rounded-r-[4rem]'];
for (const t of topics) {
  const cover = t.previewImage ? imgUrl(t.previewImage, 1200) : '';
  const items = t.list.map((p, i) => {
    const even = i % 2 === 0, thumb = p.imageUrl ? imgUrl(p.imageUrl, 800) : '';
    return `<div class="w-full min-h-[80vh] flex flex-col md:flex-row relative overflow-hidden"><div class="w-full flex items-center justify-center p-6 md:p-12 ${even ? 'md:w-[55%] md:order-1' : 'md:w-[60%] md:order-2'}">${thumb ? `<div class="overflow-hidden bg-zinc-100 dark:bg-zinc-800 ${SHAPES[i % 4]}"><img src="${esc(thumb)}" alt="${esc(p.title)}" class="w-full h-auto md:max-h-[85vh] object-contain" loading="lazy"></div>` : ''}</div><div class="w-full flex flex-col justify-center p-8 md:p-16 ${even ? 'md:w-[45%] md:order-2' : 'md:w-[40%] md:order-1'}"><span class="text-xs font-bold uppercase text-zinc-400 mb-2">${esc(p.category)}</span><h2 class="text-3xl md:text-5xl font-serif mb-6">${esc(p.title)}</h2><div class="text-sm md:text-base leading-loose text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap line-clamp-[12] mb-6">${esc(p.currentContent)}</div><div class="flex items-center justify-between pt-6 border-t border-zinc-200 dark:border-zinc-800"><button class="js-copy-btn px-4 py-2 rounded-full border text-xs font-bold uppercase" data-clipboard-text="${esc(p.currentContent)}"><i class="ri-file-copy-line"></i> Copy</button><a href="/p/${encodeURIComponent(p.id)}.html" class="text-sm font-bold uppercase tracking-widest">Explore Detail →</a></div></div></div>`;
  }).join('');
  const dir = path.join(DIST, 'topic', slug(t.name));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), headHtml({ title: t.name, canonical: `${SITE_URL}/topic/${urlPath(t.name)}/`, ogImage: cover }) + `<div class="fixed inset-0 z-50 bg-white dark:bg-zinc-950 overflow-y-auto"><a href="/topics/" class="fixed top-6 left-6 z-50 p-3 rounded-full bg-black/40 text-white"><i class="ri-arrow-left-line"></i></a><div class="min-h-[60vh] flex flex-col items-center justify-center relative bg-zinc-900 text-white text-center px-6">${cover ? `<img src="${esc(cover)}" alt="${esc(t.name)}" class="absolute inset-0 w-full h-full object-cover opacity-50">` : ''}<div class="relative z-10"><h1 class="text-6xl md:text-8xl font-serif mb-4">${esc(t.name)}</h1><p>${t.count} Prompts</p></div></div><div class="flex flex-col gap-20 py-16">${items}</div></div></body></html>`);
}

for (const p of prompts) {
  const sb = getSidebar('detail', p.category, cats);
  const descHtml = p.description ? md.parse(p.description) : '';
  const highlighted = esc(p.currentContent).replace(/(\{\{[^}]+\}\}|\[[^\]]+\])/g, '<span class="inline-block mx-0.5 px-1.5 py-0.5 rounded-md bg-zinc-200 dark:bg-zinc-700 font-semibold">$1</span>');
  const canonical = `${SITE_URL}/p/${encodeURIComponent(p.id)}.html`;
  const oImg = p.imageUrl ? imgUrl(p.imageUrl, 1200) : '';
  const dateIso = new Date(p.updatedAt || Date.now()).toISOString();
  const detail = `<div class="flex flex-col h-full"><div class="flex-1 h-full max-w-[1920px] mx-auto w-full lg:grid lg:grid-cols-12 lg:divide-x lg:divide-zinc-200 dark:lg:divide-zinc-800 overflow-hidden"><section class="js-section-info lg:col-span-7 h-full flex flex-col overflow-y-auto p-6 md:p-10 space-y-6"><div class="flex items-center gap-3 flex-wrap"><a href="/" class="p-2 rounded-full hover:bg-zinc-100"><i class="ri-arrow-left-line"></i></a><span class="px-2.5 py-1 rounded-md text-xs font-bold uppercase bg-zinc-100 dark:bg-zinc-800">${esc(p.category)}</span>${p.topic ? `<a href="/topic/${urlPath(p.topic)}/" class="px-2.5 py-1 rounded-md text-xs font-bold uppercase bg-zinc-100 dark:bg-zinc-800">${esc(p.topic)}</a>` : ''}</div><h1 class="text-3xl md:text-4xl font-bold">${esc(p.title)}</h1>${oImg ? `<img src="${esc(oImg)}" alt="${esc(p.title)}" class="w-full rounded-2xl border border-zinc-200 dark:border-zinc-800">` : ''}${descHtml ? `<div class="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 prose prose-zinc dark:prose-invert max-w-none">${descHtml}</div>` : ''}<div class="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex flex-wrap gap-2">${p.tags.map((t) => `<a href="/tag/${urlPath(t)}/" class="text-xs px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800">#${esc(t)}</a>`).join('')}</div></section><section class="js-section-prompt lg:col-span-5 h-full p-6 md:p-8 flex flex-col overflow-hidden hidden lg:flex"><div class="flex justify-between items-center mb-3"><h3 class="text-sm font-semibold">Prompt Content</h3><button class="js-copy-btn text-xs px-2.5 py-1 rounded-md border" data-clipboard-target="prompt-content-${esc(p.id)}"><i class="ri-file-copy-line"></i> Copy</button></div><div class="flex-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 overflow-y-auto"><pre id="prompt-content-${esc(p.id)}" class="font-mono text-sm leading-relaxed whitespace-pre-wrap break-words">${highlighted}</pre></div></section></div><nav class="lg:hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-zinc-900 text-white p-1.5 rounded-full flex"><button class="js-tab-btn px-6 py-2 rounded-full text-xs bg-white text-black" data-tab="info">Info</button><button class="js-tab-btn px-6 py-2 rounded-full text-xs text-zinc-400" data-tab="prompt">Prompt</button></nav></div>`;
  fs.writeFileSync(path.join(DIST, `p/${p.id}.html`), headHtml({ title: p.title, description: p.description || `AI prompt for ${p.category}`, canonical, ogType: 'article', ogImage: oImg, author: p.author || 'PromptFolio', dateIso, jsonLd: { '@context': 'https://schema.org', '@type': p.category === 'Coding' ? 'TechArticle' : 'CreativeWork', headline: p.title, dateModified: dateIso } }) + wrapLayout(detail, sb, p.title));
}

const mkUrlset = (items) => `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items.map((i) => `<url><loc>${escXml(typeof i === 'string' ? i : i.loc)}</loc>${i.lastmod ? `<lastmod>${escXml(i.lastmod)}</lastmod>` : ''}</url>`).join('')}</urlset>`;
const smapFiles = {
  'sitemap-prompts.xml': prompts.map((p) => ({ loc: `${SITE_URL}/p/${encodeURIComponent(p.id)}.html`, lastmod: new Date(p.updatedAt || Date.now()).toISOString() })),
  'sitemap-categories.xml': cats.map((c) => `${SITE_URL}/category/${urlPath(c)}/`),
  'sitemap-topics.xml': topics.map((t) => `${SITE_URL}/topic/${urlPath(t.name)}/`),
  'sitemap-authors.xml': Array.from(byAuthor.keys()).map((a) => `${SITE_URL}/author/${urlPath(a)}/`),
  'sitemap-tags.xml': Array.from(byTag.keys()).map((t) => `${SITE_URL}/tag/${urlPath(t)}/`),
  'sitemap-pages.xml': [`${SITE_URL}/`, `${SITE_URL}/topics/`, `${SITE_URL}/favorites/`],
};
for (const [f, items] of Object.entries(smapFiles)) fs.writeFileSync(path.join(DIST, 'sitemaps', f), mkUrlset(items));
const nowIso = new Date().toISOString();
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.keys(smapFiles).map((f) => `<sitemap><loc>${escXml(`${SITE_URL}/sitemaps/${f}`)}</loc><lastmod>${nowIso}</lastmod></sitemap>`).join('')}</sitemapindex>`);

const llms = `# PromptFolio\n\n> Curated AI prompt library (${prompts.length} public prompts).\n\n- [All Prompts](${SITE_URL}/)\n- [Topics](${SITE_URL}/topics/)\n- [Sitemap](${SITE_URL}/sitemap.xml)\n`;
fs.writeFileSync(path.join(DIST, 'llms.txt'), llms);
fs.writeFileSync(path.join(DIST, '.well-known/llms.txt'), llms);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

const mini = new MiniSearch({ fields: ['title', 'content', 'description', 'tags', 'category', 'topic', 'author'], storeFields: ['title', 'category', 'id', 'topic', 'imageUrl', 'description', 'author'], tokenize, searchOptions: { boost: { title: 2, topic: 1.5, category: 1.2, author: 1.2 }, fuzzy: 0.2 } });
mini.addAll(prompts.map((p) => ({ id: p.id, title: p.title, content: p.currentContent, description: p.description || '', tags: p.tags.join(' '), category: p.category, topic: p.topic || '', imageUrl: p.imageUrl || '', author: p.author || '' })));
fs.writeFileSync(path.join(DIST, 'search-index.json'), JSON.stringify(mini.toJSON()));
console.log('Done.');
