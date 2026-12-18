import React, { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  RiArrowUpDownLine, RiCloseCircleLine, RiCloseLine, RiLayoutGridLine,
  RiListCheck2, RiLoader4Line, RiMenuLine, RiSearchLine, RiUser3Line, RiWifiOffLine,
} from '@remixicon/react';
import Sidebar from './components/Sidebar';
import { Logo } from './components/Logo';
import PromptCard, { PromptCardSkeleton } from './components/PromptCard';
import SnowEffect from './components/SnowEffect';
import Pagination from './components/Pagination';
import { ConfirmModal, ExportModal, ExportScope, LoginModal } from './components/Modals';
import { Category, PromptData, PromptStatus } from './types';
import { getAuthHeaders, resolveCurrentVersion } from './utils/prompt';
import { TopicSummary, buildPromptIndex, queryPromptIndex } from './utils/promptIndex';

const PromptEditor = React.lazy(() => import('./components/PromptEditor'));
const PromptDetail = React.lazy(() => import('./components/PromptDetail'));
const TopicDetail = React.lazy(() => import('./components/TopicDetail'));
const TopicList = React.lazy(() => import('./components/TopicList'));

const ITEMS_PER_PAGE = 12;
const SITE_NAME = process.env.SITE_NAME || 'PromptFolio';

interface SiteMetaResponse {
  totalPrompts: number;
  favoritesCount: number;
  latestUpdatedAt: number;
  categories: Array<{ name: string; count: number; latest: number }>;
  tags: Array<{ name: string; count: number; latest: number }>;
  authors: Array<{ name: string; count: number; latest: number }>;
  topics: Array<TopicSummary & { latest: number }>;
}

const EMPTY_META: SiteMetaResponse = {
  totalPrompts: 0,
  favoritesCount: 0,
  latestUpdatedAt: 0,
  categories: [],
  tags: [],
  authors: [],
  topics: [],
};

const getParam = (name: string) =>
  typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(name) : null;

const setMeta = (key: string, value: string, isProp = false) => {
  const sel = isProp ? `meta[property="${key}"]` : `meta[name="${key}"]`;
  const el = document.querySelector(sel) || document.head.appendChild(document.createElement('meta'));
  el.setAttribute(isProp ? 'property' : 'name', key);
  el.setAttribute('content', value);
};

const App: React.FC = () => {
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState(false);

  const [activeTopic, setActiveTopic] = useState<string | null>(() => getParam('topic'));
  const [topicScrollPos, setTopicScrollPos] = useState(0);
  const [view, setView] = useState(() => (getParam('topic') ? 'topic-detail' : getParam('view') === 'topics' ? 'topics' : 'library'));
  const [lastView, setLastView] = useState<string | null>(null);
  const [lastActiveTopic, setLastActiveTopic] = useState<string | null>(null);

  const [prompts, setPrompts] = useState<PromptData[]>([]);
  const [serverTotal, setServerTotal] = useState(0);
  const [siteMeta, setSiteMeta] = useState<SiteMetaResponse>(EMPTY_META);
  const [topicPrompts, setTopicPrompts] = useState<PromptData[]>([]);
  const [demoPrompts, setDemoPrompts] = useState<PromptData[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [activePrompt, setActivePrompt] = useState<PromptData | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [searchQuery, setSearchQuery] = useState(() => getParam('search') || '');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [selectedCategory, setSelectedCategory] = useState(() => getParam('category') || 'All');
  const [selectedTag, setSelectedTag] = useState<string | null>(() => getParam('tag'));
  const [selectedAuthor, setSelectedAuthor] = useState<string | null>(() => getParam('author'));
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [currentPage, setCurrentPage] = useState(() => Math.max(1, parseInt(getParam('page') || '1', 10) || 1));

  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    if (typeof window === 'undefined') return 'grid';
    const saved = localStorage.getItem('pf_view_mode');
    return saved === 'list' || saved === 'grid' ? saved : window.matchMedia('(max-width: 768px)').matches ? 'list' : 'grid';
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(() =>
    typeof window !== 'undefined' ? (localStorage.getItem('pf_theme') ? localStorage.getItem('pf_theme') === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches) : false
  );
  const [confirmState, setConfirmState] = useState({ isOpen: false, title: '', message: '', action: () => {} });

  const initialIdRef = useRef<string | null>(getParam('id'));
  const hasLoadedLibraryRef = useRef(false);
  const isFirstFilterRun = useRef(true);
  const savingIdsRef = useRef<Set<string>>(new Set());
  const contentRef = useRef<HTMLDivElement>(null);
  const lastSearchUrlRef = useRef(searchQuery);
  const lastSearchFetchRef = useRef(deferredSearchQuery);
  const cursorsRef = useRef<{ key: string; map: Map<number, string> }>({ key: '', map: new Map() });
  const isSnowingSeason = useMemo(() => { const m = new Date().getMonth(); return m === 11 || m === 0; }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  };

  const persistDemo = (next: PromptData[]) => {
    if (isDemoMode) localStorage.setItem('promptfolio_data', JSON.stringify(next));
  };

  useEffect(() => localStorage.setItem('pf_view_mode', viewMode), [viewMode]);

  const demoIndex = useMemo(() => (isDemoMode ? buildPromptIndex(demoPrompts) : null), [isDemoMode, demoPrompts]);
  const demoQueryResult = useMemo(
    () => (demoIndex ? queryPromptIndex(demoIndex, { category: selectedCategory, tag: selectedTag, author: selectedAuthor, search: deferredSearchQuery, sortOrder }) : null),
    [demoIndex, selectedCategory, selectedTag, selectedAuthor, deferredSearchQuery, sortOrder]
  );

  const totalItems = isDemoMode ? (demoQueryResult?.total ?? 0) : serverTotal;
  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
  const paginatedPrompts = useMemo(
    () => (isDemoMode && demoQueryResult ? demoQueryResult.getPage(currentPage, ITEMS_PER_PAGE) : prompts),
    [isDemoMode, demoQueryResult, currentPage, prompts]
  );

  const availableAuthors = useMemo(
    () => (isDemoMode && demoIndex ? demoIndex.authors : siteMeta.authors.map((a) => a.name)),
    [isDemoMode, demoIndex, siteMeta.authors]
  );
  const availableTags = useMemo(
    () => (isDemoMode && demoIndex ? demoIndex.tags : siteMeta.tags.map((t) => t.name)),
    [isDemoMode, demoIndex, siteMeta.tags]
  );
  const availableTopics = useMemo<TopicSummary[]>(
    () => (isDemoMode && demoIndex ? demoIndex.topics : siteMeta.topics),
    [isDemoMode, demoIndex, siteMeta.topics]
  );
  const activeTopicPrompts = useMemo(
    () => (isDemoMode && demoIndex ? (activeTopic ? demoIndex.byTopic.get(activeTopic) || [] : []) : topicPrompts),
    [isDemoMode, demoIndex, activeTopic, topicPrompts]
  );

  const enterDemoMode = () => {
    setIsDemoMode(true);
    let local: PromptData[] = [];
    try {
      const parsed = JSON.parse(localStorage.getItem('promptfolio_data') || '[]');
      if (Array.isArray(parsed)) local = parsed.map((p) => ({ ...p, tags: Array.isArray(p.tags) ? p.tags : [], versions: Array.isArray(p.versions) ? p.versions : [] }));
    } catch { local = []; }
    setDemoPrompts(local);
    const pendingId = initialIdRef.current;
    if (pendingId) {
      initialIdRef.current = null;
      const found = local.find((p) => p.id === pendingId);
      if (found) { setActivePrompt(found); setView('detail'); }
    }
    setIsLoading(false);
  };

  const fetchSiteMeta = async (tokenOverride?: string | null) => {
    try {
      const headers = tokenOverride !== undefined ? (tokenOverride ? { Authorization: `Bearer ${tokenOverride}` } : {}) : getAuthHeaders();
      const res = await fetch('/api/meta', { headers, cache: Object.keys(headers).length ? 'no-store' : 'default' });
      if (!res.ok || !(res.headers.get('content-type') || '').includes('application/json')) throw new Error(String(res.status));
      setSiteMeta(await res.json());
    } catch {
      // Handled by main fetch / demo fallback
    }
  };

  const openPromptById = async (id: string, fallbackPrompt?: PromptData, targetView: 'detail' | 'editor' = 'detail') => {
    if (fallbackPrompt) { setActivePrompt(fallbackPrompt); setView(targetView); }
    if (isDemoMode || (fallbackPrompt && fallbackPrompt.versions.length > 0)) return;
    try {
      const res = await fetch(`/api/prompts/${encodeURIComponent(id)}`, { headers: getAuthHeaders() });
      if (!res.ok) return;
      const full: PromptData = await res.json();
      setPrompts((prev) => prev.map((p) => (p.id === full.id ? full : p)));
      setTopicPrompts((prev) => prev.map((p) => (p.id === full.id ? full : p)));
      setActivePrompt((curr) => (!fallbackPrompt || curr?.id === full.id ? full : curr));
      if (!fallbackPrompt) setView(targetView);
      return true;
    } catch {
      return false;
    }
  };

  const openPrompt = (prompt: PromptData, targetView: 'detail' | 'editor') => {
    void openPromptById(prompt.id, prompt, targetView);
  };

  // Initial auth verification + metadata hydration + optional ?id= deep link
  useEffect(() => {
    (async () => {
      let verifiedToken: string | null = null;
      try {
        const stored = localStorage.getItem('pf_auth_token');
        const res = await fetch('/api/auth/verify', { method: 'POST', headers: stored ? { Authorization: `Bearer ${stored}` } : {} });
        if (res.ok) { verifiedToken = stored; setIsAuthenticated(true); }
        else if (stored) localStorage.removeItem('pf_auth_token');
      } catch {}

      await fetchSiteMeta(verifiedToken);
      if (initialIdRef.current) {
        const ok = await openPromptById(initialIdRef.current, undefined, 'detail');
        if (ok) initialIdRef.current = null;
      }
      setAuthReady(true);
    })();
  }, []);

  // Paginated server fetch for library view
  useEffect(() => {
    if (!authReady || isDemoMode || (view === 'topics' && hasLoadedLibraryRef.current)) return;

    const filterKey = JSON.stringify({ selectedCategory, selectedTag, selectedAuthor, deferredSearchQuery, sortOrder, isAuthenticated });
    if (cursorsRef.current.key !== filterKey) {
      cursorsRef.current = { key: filterKey, map: new Map() };
    }

    const searchChanged = lastSearchFetchRef.current !== deferredSearchQuery;
    lastSearchFetchRef.current = deferredSearchQuery;

    const controller = new AbortController();
    const run = async () => {
      setIsLoading(true);
      try {
        const headers = getAuthHeaders();
        const params = new URLSearchParams({ limit: String(ITEMS_PER_PAGE), page: String(currentPage), withTotal: '1' });
        if (selectedCategory !== 'All') params.set('category', selectedCategory);
        if (selectedTag) params.set('tag', selectedTag);
        if (selectedAuthor) params.set('author', selectedAuthor);
        if (sortOrder !== 'newest') params.set('sort', sortOrder);
        if (deferredSearchQuery.trim()) params.set('q', deferredSearchQuery.trim());

        const prevCursor = currentPage > 1 ? cursorsRef.current.map.get(currentPage - 1) : undefined;
        if (prevCursor) params.set('cursor', prevCursor);

        const res = await fetch(`/api/prompts?${params.toString()}`, {
          headers,
          cache: Object.keys(headers).length ? 'no-store' : 'default',
          signal: controller.signal,
        });
        if (!res.ok || !(res.headers.get('content-type') || '').includes('application/json')) throw new Error(String(res.status));
        const data = (await res.json()) as { items: PromptData[]; total: number } | PromptData[];
        hasLoadedLibraryRef.current = true;
        if (Array.isArray(data)) {
          setPrompts(data);
          setServerTotal(data.length);
        } else {
          setPrompts(data.items);
          setServerTotal(data.total);
          if (data.items.length > 0) {
            const tail = data.items[data.items.length - 1];
            cursorsRef.current.map.set(currentPage, `${tail.updatedAt}_${tail.id}`);
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        enterDemoMode();
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    const timer = window.setTimeout(run, searchChanged ? 180 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [authReady, isDemoMode, isAuthenticated, selectedCategory, selectedTag, selectedAuthor, deferredSearchQuery, sortOrder, currentPage, refreshNonce]);

  // Topic detail on-demand fetch (uses partial topic index)
  useEffect(() => {
    if (!authReady || isDemoMode || view !== 'topic-detail' || !activeTopic) return;
    const controller = new AbortController();
    (async () => {
      try {
        const headers = getAuthHeaders();
        const res = await fetch(`/api/prompts?topic=${encodeURIComponent(activeTopic)}&limit=200`, {
          headers,
          cache: Object.keys(headers).length ? 'no-store' : 'default',
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as PromptData[];
          if (Array.isArray(data)) setTopicPrompts(data);
        }
      } catch {
        // Ignore aborts
      }
    })();
    return () => controller.abort();
  }, [authReady, isDemoMode, isAuthenticated, view, activeTopic, refreshNonce]);

  useEffect(() => {
    if (isLoading && view === 'library') return;

    const lockedDetail = view === 'detail' && activePrompt?.status === PromptStatus.PRIVATE && !isAuthenticated;
    const title =
      view === 'detail' && activePrompt ? (lockedDetail ? `Protected Content | ${SITE_NAME}` : `${activePrompt.title} | ${SITE_NAME}`)
      : view === 'topic-detail' && activeTopic ? `${activeTopic} | ${SITE_NAME}`
      : view === 'topics' ? (currentPage > 1 ? `Topics (Page ${currentPage}) | ${SITE_NAME}` : `Topics | ${SITE_NAME}`)
      : selectedAuthor ? `Prompts by ${selectedAuthor} | ${SITE_NAME}`
      : selectedTag ? `#${selectedTag} Prompts | ${SITE_NAME}`
      : selectedCategory !== 'All' ? `${selectedCategory} Prompts | ${SITE_NAME}`
      : view === 'editor' ? `Editor | ${SITE_NAME}`
      : deferredSearchQuery ? `Search: ${deferredSearchQuery} | ${SITE_NAME}`
      : currentPage > 1 ? `${SITE_NAME} (Page ${currentPage})` : SITE_NAME;

    const desc =
      view === 'detail' && activePrompt
        ? (lockedDetail ? 'This content is private and requires authentication to view.' : activePrompt.description || `AI prompt template for ${activePrompt.category} in PromptFolio.`)
        : 'Discover, organize, version, and optimize battle-tested AI prompts for Gemini, GPT-4, Claude, and Midjourney.';

    document.title = title;
    setMeta('description', desc);
    setMeta('og:title', title, true);
    setMeta('og:description', desc, true);
    setMeta('og:type', view === 'detail' && activePrompt ? 'article' : 'website', true);
    setMeta('twitter:title', title);
    setMeta('twitter:description', desc);

    const params = new URLSearchParams();
    if (view === 'detail' && activePrompt) params.set('id', activePrompt.id);
    else if (view === 'topic-detail' && activeTopic) params.set('topic', activeTopic);
    else if (view === 'topics') { params.set('view', 'topics'); if (currentPage > 1) params.set('page', String(currentPage)); }
    else if (view === 'library') {
      if (selectedCategory !== 'All') params.set('category', selectedCategory);
      if (selectedTag) params.set('tag', selectedTag);
      if (selectedAuthor) params.set('author', selectedAuthor);
      if (deferredSearchQuery) params.set('search', deferredSearchQuery);
      if (currentPage > 1) params.set('page', String(currentPage));
    }

    const nextSearch = params.toString() ? `?${params.toString()}` : '';
    const canonical = `${window.location.origin}${window.location.pathname}${nextSearch}`;
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) { link = document.head.appendChild(document.createElement('link')); link.setAttribute('rel', 'canonical'); }
    link.setAttribute('href', canonical);
    setMeta('og:url', canonical, true);

    if (window.location.search !== nextSearch) {
      const searchOnly = lastSearchUrlRef.current !== deferredSearchQuery;
      lastSearchUrlRef.current = deferredSearchQuery;
      window.history[searchOnly ? 'replaceState' : 'pushState']({}, '', nextSearch || window.location.pathname);
    }
  }, [view, activePrompt, activeTopic, selectedCategory, selectedTag, selectedAuthor, deferredSearchQuery, isAuthenticated, isLoading, currentPage]);

  useEffect(() => {
    const onPop = () => {
      const p = new URLSearchParams(window.location.search);
      setCurrentPage(Math.max(1, parseInt(p.get('page') || '1', 10) || 1));
      const id = p.get('id');
      const topic = p.get('topic');
      if (id) {
        const localFound = (isDemoMode ? demoPrompts : [...prompts, ...topicPrompts]).find((x) => x.id === id);
        if (localFound) openPrompt(localFound, 'detail');
        else if (!isDemoMode) void openPromptById(id, undefined, 'detail');
        else { setActivePrompt(null); setView('library'); }
      } else if (topic) { setActiveTopic(topic); setView('topic-detail'); }
      else if (p.get('view') === 'topics') setView('topics');
      else {
        setActivePrompt(null); setActiveTopic(null); setView('library');
        setSelectedCategory(p.get('category') || 'All');
        setSelectedTag(p.get('tag')); setSelectedAuthor(p.get('author')); setSearchQuery(p.get('search') || '');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [isDemoMode, demoPrompts, prompts, topicPrompts]);

  useEffect(() => {
    if (isFirstFilterRun.current) { isFirstFilterRun.current = false; return; }
    if (view === 'library') setCurrentPage(1);
  }, [selectedCategory, deferredSearchQuery, selectedTag, selectedAuthor, sortOrder]);

  useEffect(() => { contentRef.current?.scrollTo({ top: 0, behavior: 'smooth' }); }, [currentPage]);

  const handleLogin = async () => {
    try {
      const res = await fetch('/api/auth/verify', { method: 'POST', headers: { Authorization: `Bearer ${passwordInput}` } });
      if (!res.ok) return setLoginError(true);
      localStorage.setItem('pf_auth_token', passwordInput);
      setIsAuthenticated(true); setIsLoginModalOpen(false); setLoginError(false);
      const token = passwordInput;
      setPasswordInput('');
      cursorsRef.current.map.clear();
      await fetchSiteMeta(token);
      setRefreshNonce((n) => n + 1);
    } catch { setLoginError(true); }
  };

  const handleLogout = async () => {
    setIsAuthenticated(false);
    localStorage.removeItem('pf_auth_token');
    setActivePrompt(null); setView('library');
    cursorsRef.current.map.clear();
    await fetchSiteMeta(null);
    setRefreshNonce((n) => n + 1);
  };

  const handleSavePrompt = async (data: PromptData) => {
    if (savingIdsRef.current.has(data.id)) return;
    savingIdsRef.current.add(data.id);
    try {
      if (!isDemoMode) {
        const res = await fetch('/api/prompts', { method: 'POST', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify(data) });
        if (res.status === 401) { showToast('Session expired. Please login again.'); await handleLogout(); return; }
        if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || `Save failed (${res.status})`);
        cursorsRef.current.map.clear();
        void fetchSiteMeta();
        setRefreshNonce((n) => n + 1);
      } else {
        setDemoPrompts((prev) => { const next = prev.some((p) => p.id === data.id) ? prev.map((p) => (p.id === data.id ? data : p)) : [data, ...prev]; persistDemo(next); return next; });
      }
      setActivePrompt(data); setView('detail');
    } finally {
      savingIdsRef.current.delete(data.id);
    }
  };

  const handleDeletePrompt = (id: string) => {
    setConfirmState({
      isOpen: true,
      title: 'Delete Prompt?',
      message: 'This action cannot be undone. All versions of this prompt will be permanently removed.',
      action: async () => {
        if (!isDemoMode) {
          try {
            const res = await fetch(`/api/prompts/${encodeURIComponent(id)}`, { method: 'DELETE', headers: getAuthHeaders() });
            if (res.status === 401) { showToast('Session expired. Please login again.'); await handleLogout(); setConfirmState((s) => ({ ...s, isOpen: false })); return; }
            if (!res.ok) throw new Error(`Delete failed (${res.status})`);
            cursorsRef.current.map.clear();
            void fetchSiteMeta();
            setRefreshNonce((n) => n + 1);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to delete');
            setConfirmState((s) => ({ ...s, isOpen: false }));
            return;
          }
        } else {
          setDemoPrompts((prev) => { const next = prev.filter((p) => p.id !== id); persistDemo(next); return next; });
        }
        setPrompts((prev) => prev.filter((p) => p.id !== id));
        setTopicPrompts((prev) => prev.filter((p) => p.id !== id));
        setView('library'); setActivePrompt(null); setConfirmState((s) => ({ ...s, isOpen: false }));
      },
    });
  };

  const handleToggleFavorite = async (id: string) => {
    const target = (isDemoMode ? demoPrompts : [...prompts, ...topicPrompts, ...(activePrompt ? [activePrompt] : [])]).find((p) => p.id === id);
    if (!target) return;
    const nextFav = !target.isFavorite;
    const patchList = (prev: PromptData[]) => prev.map((p) => (p.id === id ? { ...p, isFavorite: nextFav } : p));
    if (isDemoMode) setDemoPrompts((prev) => { const next = patchList(prev); persistDemo(next); return next; });
    else { setPrompts(patchList); setTopicPrompts(patchList); }
    setActivePrompt((curr) => (curr?.id === id ? { ...curr, isFavorite: nextFav } : curr));
    if (isDemoMode) return;
    try {
      const res = await fetch(`/api/prompts/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify({ isFavorite: nextFav }) });
      if (!res.ok) throw new Error();
      void fetchSiteMeta();
      if (selectedCategory === 'Favorites') setRefreshNonce((n) => n + 1);
    } catch {
      const revert = (prev: PromptData[]) => prev.map((p) => (p.id === id ? { ...p, isFavorite: !nextFav } : p));
      setPrompts(revert);
      setTopicPrompts(revert);
      setActivePrompt((curr) => (curr?.id === id ? { ...curr, isFavorite: !nextFav } : curr));
      showToast('Failed to update favorite status.');
    }
  };

  const performExport = async (scope: ExportScope, value: string) => {
    let filtered: PromptData[] = [];
    if (isDemoMode && demoIndex) {
      const pick = (ids?: number[]) => (ids || []).map((i) => demoIndex.sorted[i]);
      filtered = scope === 'author' ? pick(demoIndex.byAuthor.get(value))
        : scope === 'category' ? pick(demoIndex.byCategory.get(value))
        : scope === 'topic' ? (demoIndex.byTopic.get(value) || [])
        : scope === 'tag' ? pick(demoIndex.byTag.get(value))
        : demoIndex.sorted;
    } else {
      try {
        const params = new URLSearchParams({ all: '1' });
        if (scope === 'author' || scope === 'category' || scope === 'topic' || scope === 'tag') params.set(scope, value);
        const res = await fetch(`/api/prompts?${params.toString()}`, { headers: getAuthHeaders(), cache: 'no-store' });
        if (!res.ok) throw new Error();
        filtered = (await res.json()) as PromptData[];
      } catch {
        return showToast('Failed to export backup.');
      }
    }
    if (!filtered.length) return showToast('No prompts found matching your criteria.');

    const md = filtered.map((p) => `# ${p.title}\n\n${resolveCurrentVersion(p).content || '(No Content)'}`).join('\n\n---\n\n');
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `promptfolio_export_${scope}${value ? `-${value.replace(/\s+/g, '_')}` : ''}_${new Date().toISOString().slice(0, 10)}.md` });
    a.click();
    URL.revokeObjectURL(url);
    setIsExportModalOpen(false);
  };

  const handleResetHome = () => {
    setSelectedCategory('All'); setSelectedTag(null); setSelectedAuthor(null); setSearchQuery('');
    setCurrentPage(1); setView('library'); setActivePrompt(null); setActiveTopic(null);
    setTopicScrollPos(0); setSidebarOpen(false); setLastView(null); setLastActiveTopic(null);
  };

  const gridClass = viewMode === 'grid' ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4' : 'grid-cols-1 max-w-5xl mx-auto';

  return (
    <div className="flex h-full w-full overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      {isSnowingSeason && <SnowEffect />}
      {toast && <div className="fixed top-4 right-4 z-[110] px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium shadow-lg">{toast}</div>}

      <ConfirmModal {...confirmState} onCancel={() => setConfirmState((s) => ({ ...s, isOpen: false }))} onConfirm={confirmState.action} />
      <ExportModal isOpen={isExportModalOpen} onClose={() => setIsExportModalOpen(false)} onExport={performExport} authors={availableAuthors} tags={availableTags} topics={availableTopics.map((t) => t.name)} categories={Object.values(Category)} />
      <LoginModal isOpen={isLoginModalOpen} password={passwordInput} error={loginError} onPasswordChange={setPasswordInput} onSubmit={handleLogin} onClose={() => setIsLoginModalOpen(false)} />

      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setSidebarOpen(false)} />}

      <Sidebar
        siteName={SITE_NAME} selectedCategory={selectedCategory}
        onSelectCategory={(cat) => { setSelectedCategory(cat); setSelectedTag(null); setSelectedAuthor(null); setView('library'); setCurrentPage(1); setSidebarOpen(false); }}
        onCreateNew={() => { setActivePrompt(null); setView('editor'); setSidebarOpen(false); }}
        isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} isAuthenticated={isAuthenticated}
        onLogin={() => setIsLoginModalOpen(true)} onLogout={handleLogout} isDarkMode={isDarkMode}
        onToggleTheme={() => { const next = !isDarkMode; setIsDarkMode(next); localStorage.setItem('pf_theme', next ? 'dark' : 'light'); document.documentElement.classList.toggle('dark', next); document.documentElement.style.colorScheme = next ? 'dark' : 'light'; }}
        isCollapsed={isSidebarCollapsed} toggleCollapse={() => setIsSidebarCollapsed((c) => !c)}
        onExport={() => setIsExportModalOpen(true)} onLogoClick={handleResetHome} currentView={view}
        onNavigate={(v) => { setView(v); setCurrentPage(1); setSidebarOpen(false); }}
      />

      <main className="flex-1 flex flex-col h-full min-w-0 relative overflow-hidden">
        {view === 'library' && (
          <div className="h-full flex flex-col">
            <div className="sticky top-0 z-20 bg-zinc-50/95 dark:bg-zinc-950/95 backdrop-blur-sm border-b border-zinc-200/50 dark:border-zinc-800/50 px-6 md:px-10 py-4">
              <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="flex items-center gap-3 w-full md:w-96">
                  <button className="md:hidden p-2 -ml-2 text-zinc-500" onClick={() => setSidebarOpen(true)} aria-label="Open Sidebar"><RiMenuLine size={24} /></button>
                  <button type="button" className="flex items-center gap-2 md:hidden mr-2 shrink-0" onClick={handleResetHome}>
                    <Logo className="w-6 h-6 text-zinc-900 dark:text-zinc-100" />
                    <span className="font-bold truncate max-w-[100px]">{SITE_NAME}</span>
                  </button>
                  <div className="relative flex-1">
                    <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                    <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search..." aria-label="Search prompts" className="w-full pl-9 pr-8 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm outline-none" />
                    {searchQuery && <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400" aria-label="Clear Search"><RiCloseCircleLine size={14} /></button>}
                  </div>
                  <span className="hidden lg:block text-xs font-medium text-zinc-400 whitespace-nowrap border-l border-zinc-300 dark:border-zinc-700 pl-3">{totalItems} Items</span>
                </div>

                <div className="flex items-center justify-between md:justify-end w-full md:w-auto gap-3 md:gap-6">
                  <div className="relative">
                    <RiArrowUpDownLine size={16} className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                    <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')} aria-label="Sort Order" className="appearance-none pl-8 pr-8 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-medium cursor-pointer min-w-[130px]">
                      <option value="newest">Newest First</option>
                      <option value="oldest">Oldest First</option>
                    </select>
                  </div>
                  <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg">
                    {(['grid', 'list'] as const).map((m) => (
                      <button key={m} onClick={() => setViewMode(m)} aria-label={m === 'grid' ? 'Grid View' : 'List View'} className={`p-1.5 rounded ${viewMode === m ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-white' : 'text-zinc-400'}`}>
                        {m === 'grid' ? <RiLayoutGridLine size={16} /> : <RiListCheck2 size={16} />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {(selectedTag || selectedAuthor) && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {selectedTag && (
                    <div className="flex items-center gap-2 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3 py-1 rounded-full text-xs font-bold">
                      <span>#{selectedTag}</span>
                      <button onClick={() => setSelectedTag(null)} aria-label="Remove Tag Filter"><RiCloseLine size={14} /></button>
                    </div>
                  )}
                  {selectedAuthor && (
                    <div className="flex items-center gap-2 bg-zinc-200 dark:bg-zinc-800 px-3 py-1 rounded-full text-xs font-bold border border-zinc-300 dark:border-zinc-700">
                      <RiUser3Line size={12} /><span>{selectedAuthor}</span>
                      <button onClick={() => setSelectedAuthor(null)} aria-label="Remove Author Filter"><RiCloseLine size={14} /></button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div ref={contentRef} className="flex-1 overflow-y-auto px-6 md:px-10 pb-24 scrollbar-hide pt-6">
              {isLoading ? (
                <div className={`grid gap-6 mb-8 ${gridClass}`}>{Array.from({ length: 8 }).map((_, i) => <PromptCardSkeleton key={i} viewMode={viewMode} />)}</div>
              ) : totalItems > 0 ? (
                <>
                  <div className={`grid gap-6 mb-8 ${gridClass}`}>
                    {paginatedPrompts.map((p, i) => (
                      <PromptCard key={p.id} prompt={p} onClick={(x) => openPrompt(x, 'detail')} onTagClick={setSelectedTag} isAuthenticated={isAuthenticated} viewMode={viewMode} priority={i < 4} />
                    ))}
                  </div>
                  <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
                </>
              ) : (
                <div className="flex flex-col items-center justify-center h-96 text-zinc-400">
                  <div className="w-16 h-16 bg-zinc-100 dark:bg-zinc-900 rounded-full flex items-center justify-center mb-4"><RiSearchLine size={24} className="opacity-50" /></div>
                  <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">No prompts found</p>
                  <p className="text-sm max-w-xs text-center mt-2">Try adjusting your search terms or category filters.</p>
                  {isAuthenticated && <button onClick={() => { setActivePrompt(null); setView('editor'); }} className="mt-6 text-sm font-medium text-zinc-900 dark:text-zinc-100 underline underline-offset-4">Create a new prompt</button>}
                </div>
              )}
            </div>

            {isDemoMode && !isLoading && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 text-orange-700 dark:text-orange-400 text-xs font-medium rounded-full flex items-center gap-2 z-20">
                <RiWifiOffLine size={14} /><span>Demo Mode (Offline)</span>
              </div>
            )}
          </div>
        )}

        <Suspense fallback={<div className="h-full w-full flex items-center justify-center text-zinc-400"><RiLoader4Line className="animate-spin" size={32} /></div>}>
          {view === 'detail' && activePrompt && (
            <PromptDetail
              prompt={activePrompt}
              onBack={() => { setView(activeTopic ? 'topic-detail' : 'library'); setActivePrompt(null); }}
              onEdit={(p) => openPrompt(p, 'editor')}
              onDelete={handleDeletePrompt}
              onToggleFavorite={handleToggleFavorite}
              isAuthenticated={isAuthenticated}
              onLogin={() => setIsLoginModalOpen(true)}
              onTagClick={(t) => { setSelectedTag(t); setView('library'); }}
              onAuthorClick={(a) => { setSelectedAuthor(a); setView('library'); }}
              onTopicClick={(t) => { setLastView('detail'); setLastActiveTopic(activeTopic); setActiveTopic(t); setView('topic-detail'); setTopicScrollPos(0); }}
            />
          )}
          {view === 'topics' && (
            <TopicList
              topics={availableTopics} currentPage={currentPage} onPageChange={setCurrentPage}
              onSelectTopic={(t) => { setLastView('topics'); setLastActiveTopic(activeTopic); setActiveTopic(t); setView('topic-detail'); setTopicScrollPos(0); }}
              onOpenSidebar={() => setSidebarOpen(true)}
            />
          )}
          {view === 'topic-detail' && activeTopic && (
            <TopicDetail
              topic={activeTopic} prompts={activeTopicPrompts}
              onBack={() => { setView(lastView === 'detail' ? 'detail' : 'topics'); setActiveTopic(lastView === 'detail' ? lastActiveTopic : null); setLastView(null); setLastActiveTopic(null); setTopicScrollPos(0); }}
              onViewDetail={(p, pos) => { setTopicScrollPos(pos); openPrompt(p, 'detail'); }}
              isAuthenticated={isAuthenticated} initialScrollPos={topicScrollPos}
            />
          )}
          {view === 'editor' && (
            <PromptEditor
              key={activePrompt?.id ?? 'new'}
              initialData={activePrompt} onSave={handleSavePrompt} onDelete={handleDeletePrompt}
              onCancel={() => setView(activeTopic ? 'topic-detail' : activePrompt ? 'detail' : 'library')}
              existingAuthors={availableAuthors} existingTags={availableTags} existingTopics={availableTopics.map((t) => t.name)}
            />
          )}
        </Suspense>
      </main>
    </div>
  );
};

export default App;
