(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeImg = (u, w) => {
    if (!u) return '';
    if (u.startsWith('/')) return u;
    try { const p = new URL(u); return (p.protocol === 'https:' || p.protocol === 'http:') ? (u.includes('wsrv.nl') ? u : `https://wsrv.nl/?url=${encodeURIComponent(u)}&w=${w}&q=80&output=webp`) : ''; } catch { return ''; }
  };

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.js-theme-toggle').forEach((b) => b.addEventListener('click', () => {
      const dark = document.documentElement.classList.toggle('dark');
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
      localStorage.setItem('pf_theme', dark ? 'dark' : 'light');
    }));

    const sidebar = document.querySelector('.js-sidebar'), overlay = document.querySelector('.js-sidebar-overlay');
    const setSb = (show) => {
      if (!sidebar) return;
      sidebar.classList.toggle('-translate-x-full', !show);
      sidebar.classList.toggle('translate-x-0', show);
      overlay?.classList.toggle('hidden', !show);
    };
    document.querySelectorAll('.js-sidebar-open').forEach((b) => b.addEventListener('click', () => setSb(true)));
    document.querySelectorAll('.js-sidebar-close').forEach((b) => b.addEventListener('click', () => setSb(false)));
    overlay?.addEventListener('click', () => setSb(false));

    document.querySelectorAll('.js-copy-btn').forEach((btn) => btn.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      const id = btn.getAttribute('data-clipboard-target');
      const text = id ? document.getElementById(id)?.innerText || '' : btn.getAttribute('data-clipboard-text') || '';
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        const prev = btn.innerHTML;
        btn.innerHTML = '<i class="ri-check-line"></i>';
        setTimeout(() => (btn.innerHTML = prev), 2000);
      } catch {}
    }));

    const tabs = document.querySelectorAll('.js-tab-btn'), info = document.querySelector('.js-section-info'), prompt = document.querySelector('.js-section-prompt');
    if (info && prompt) {
      tabs.forEach((tab) => tab.addEventListener('click', () => {
        const target = tab.getAttribute('data-tab');
        tabs.forEach((t) => {
          const on = t.getAttribute('data-tab') === target;
          t.classList.toggle('bg-white', on); t.classList.toggle('text-black', on); t.classList.toggle('text-zinc-400', !on);
        });
        info.classList.toggle('hidden', target !== 'info'); info.classList.toggle('flex', target === 'info');
        prompt.classList.toggle('hidden', target !== 'prompt'); prompt.classList.toggle('flex', target === 'prompt');
      }));
    }

    const input = document.getElementById('site-search'), clearBtn = document.getElementById('search-clear');
    const staticGrid = document.getElementById('static-content-grid'), searchGrid = document.getElementById('search-results-grid');
    if (!input || !staticGrid || !searchGrid) return;

    const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
    const tokenize = (t) => (!t ? [] : seg ? Array.from(seg.segment(t), (x) => x.segment.trim()).filter(Boolean) : t.split(/\s+/).filter(Boolean));
    let mini = null, loading = false, results = [], page = 1, timer = null;

    async function loadIndex() {
      if (mini || loading) return;
      loading = true;
      try {
        const res = await fetch('/search-index.json');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        mini = MiniSearch.loadJSON(await res.text(), {
          fields: ['title', 'content', 'description', 'tags', 'category', 'topic', 'author'],
          storeFields: ['title', 'category', 'id', 'topic', 'imageUrl', 'description', 'author'],
          tokenize,
          searchOptions: { boost: { title: 2, topic: 1.5, category: 1.2, author: 1.2 }, fuzzy: 0.2 },
        });
      } catch (err) {
        searchGrid.innerHTML = `<div class="col-span-full text-center text-red-500 py-12">${esc(err.message)}</div>`;
      } finally {
        loading = false;
        if (input.value.trim()) input.dispatchEvent(new Event('input'));
      }
    }

    function render() {
      if (!results.length) { searchGrid.innerHTML = '<div class="col-span-full text-center text-zinc-400 py-16">No results found</div>'; return; }
      const total = Math.ceil(results.length / 12);
      if (page > total) page = 1;
      const cards = results.slice((page - 1) * 12, page * 12).map((item) => {
        const img = safeImg(item.imageUrl, 400);
        return `<a href="/p/${encodeURIComponent(item.id)}.html" class="block bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col h-[280px] overflow-hidden"><span class="text-xs font-bold uppercase text-zinc-500 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 w-fit mb-3">${esc(item.category || 'Other')}</span><h3 class="text-base font-bold mb-2 line-clamp-1">${esc(item.title)}</h3>${img ? `<img src="${esc(img)}" class="w-full h-32 mb-3 rounded-lg object-cover" loading="lazy">` : ''}<p class="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-${img ? '2' : '6'}">${esc(item.description || '')}</p></a>`;
      }).join('');
      const pag = total > 1 ? `<div class="col-span-full flex justify-center gap-1 py-6">${Array.from({ length: total }, (_, i) => i + 1).map((n) => `<button data-page="${n}" class="w-8 h-8 rounded-lg text-xs font-medium ${n === page ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'text-zinc-600'}">${n}</button>`).join('')}</div>` : '';
      searchGrid.innerHTML = cards + pag;
      searchGrid.querySelectorAll('button[data-page]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); page = Number(b.getAttribute('data-page')) || 1; render(); document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' }); }));
    }

    const clear = () => { input.value = ''; clearBtn?.classList.add('hidden'); searchGrid.classList.add('hidden'); searchGrid.innerHTML = ''; staticGrid.classList.remove('hidden'); };
    clearBtn?.addEventListener('click', clear);
    input.addEventListener('focus', loadIndex);
    input.addEventListener('input', (e) => {
      clearTimeout(timer);
      const q = e.target.value.trim();
      clearBtn?.classList.toggle('hidden', !q);
      if (!q) return clear();
      timer = setTimeout(async () => {
        if (!mini && !loading) await loadIndex();
        if (!mini) return;
        staticGrid.classList.add('hidden'); searchGrid.classList.remove('hidden');
        results = mini.search(q, { prefix: true }); page = 1; render();
      }, 200);
    });
  });
})();
