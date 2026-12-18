import { PromptData } from '../types';
import { resolveCurrentVersion } from './prompt';

export interface TopicSummary {
  name: string;
  count: number;
  previewImage?: string;
}

export interface PromptIndex {
  sorted: PromptData[];
  byId: Map<string, PromptData>;
  byCategory: Map<string, number[]>;
  byTag: Map<string, number[]>;
  byAuthor: Map<string, number[]>;
  byTopic: Map<string, PromptData[]>;
  favorites: number[];
  searchable: string[];
  unigrams: Map<number, number[]>;
  bigrams: Map<number, number[]>;
  trigrams: Map<number, number[]>;
  authors: string[];
  tags: string[];
  topics: TopicSummary[];
}

export interface QueryFilters {
  category: string;
  tag: string | null;
  author: string | null;
  search: string;
  sortOrder: 'newest' | 'oldest';
}

export interface QueryResult {
  total: number;
  getPage(page: number, perPage: number): PromptData[];
}

const NL = 10;
const POW32 = 4294967296;

function pushNumPosting(map: Map<number, number[]>, key: number, idx: number): void {
  const list = map.get(key);
  if (!list) map.set(key, [idx]);
  else if (list[list.length - 1] !== idx) list.push(idx);
}

function pushStrPosting(map: Map<string, number[]>, key: string, idx: number): void {
  const list = map.get(key);
  if (!list) map.set(key, [idx]);
  else if (list[list.length - 1] !== idx) list.push(idx);
}

/** Rarest-first intersection of sorted ascending index arrays (two-pointer or binary search). */
function intersectSorted(lists: number[][]): number[] {
  if (lists.length === 0) return [];
  if (lists.length === 1) return lists[0];
  lists.sort((a, b) => a.length - b.length);
  let acc = lists[0];

  for (let k = 1; k < lists.length && acc.length > 0; k++) {
    const other = lists[k];
    const next: number[] = [];
    if (acc.length * 16 < other.length) {
      let lo = 0;
      for (const target of acc) {
        let l = lo, r = other.length - 1;
        while (l <= r) {
          const mid = (l + r) >>> 1, v = other[mid];
          if (v === target) { next.push(target); lo = mid + 1; break; }
          if (v < target) l = mid + 1; else r = mid - 1;
        }
      }
    } else {
      let i = 0, j = 0;
      while (i < acc.length && j < other.length) {
        const a = acc[i], b = other[j];
        if (a === b) { next.push(a); i++; j++; }
        else if (a < b) i++; else j++;
      }
    }
    acc = next;
  }
  return acc;
}

export function buildPromptIndex(prompts: PromptData[]): PromptIndex {
  const sorted = [...prompts].sort((a, b) => b.updatedAt - a.updatedAt);
  const byId = new Map<string, PromptData>();
  const byCategory = new Map<string, number[]>();
  const byTag = new Map<string, number[]>();
  const byAuthor = new Map<string, number[]>();
  const byTopic = new Map<string, PromptData[]>();
  const topicMeta = new Map<string, { count: number; previewImage?: string }>();
  const favorites: number[] = [];
  const searchable = new Array<string>(sorted.length);
  const unigrams = new Map<number, number[]>();
  const bigrams = new Map<number, number[]>();
  const trigrams = new Map<number, number[]>();

  for (let idx = 0; idx < sorted.length; idx++) {
    const p = sorted[idx];
    byId.set(p.id, p);
    if (p.category) pushStrPosting(byCategory, p.category, idx);
    if (p.isFavorite) favorites.push(idx);
    if (p.author) pushStrPosting(byAuthor, p.author, idx);
    if (p.topic) {
      const list = byTopic.get(p.topic) || [];
      list.push(p);
      byTopic.set(p.topic, list);
      const m = topicMeta.get(p.topic) || { count: 0, previewImage: undefined };
      m.count++;
      if (!m.previewImage && p.imageUrl) m.previewImage = p.imageUrl;
      topicMeta.set(p.topic, m);
    }
    for (const tag of p.tags) pushStrPosting(byTag, tag, idx);

    const text = [p.title, p.description, resolveCurrentVersion(p).content, p.tags.join('\n'), p.author || '', p.topic || '', p.category || '']
      .join('\n')
      .toLowerCase();
    searchable[idx] = text;

    // Integer-packed n-gram indexing eliminates millions of transient substring allocations
    const len = text.length;
    for (let i = 0; i < len; i++) {
      const c1 = text.charCodeAt(i);
      if (c1 === NL) continue;
      pushNumPosting(unigrams, c1, idx);
      if (i + 1 < len) {
        const c2 = text.charCodeAt(i + 1);
        if (c2 === NL) continue;
        pushNumPosting(bigrams, (c1 << 16) | c2, idx);
        if (i + 2 < len) {
          const c3 = text.charCodeAt(i + 2);
          if (c3 !== NL) pushNumPosting(trigrams, c1 * POW32 + (c2 << 16) + c3, idx);
        }
      }
    }
  }

  return {
    sorted, byId, byCategory, byTag, byAuthor, byTopic, favorites, searchable, unigrams, bigrams, trigrams,
    authors: Array.from(byAuthor.keys()).sort(),
    tags: Array.from(byTag.keys()).sort(),
    topics: Array.from(topicMeta.entries()).map(([name, m]) => ({ name, ...m })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export function queryPromptIndex(index: PromptIndex, filters: QueryFilters): QueryResult {
  const lists: number[][] = [];
  if (filters.category === 'Favorites') lists.push(index.favorites);
  else if (filters.category && filters.category !== 'All') lists.push(index.byCategory.get(filters.category) || []);
  if (filters.tag !== null) lists.push(index.byTag.get(filters.tag) || []);
  if (filters.author !== null) lists.push(index.byAuthor.get(filters.author) || []);

  const q = filters.search.toLowerCase();
  let matched: number[] | null = null;
  let exactByNgram = false;

  if (q.length === 1) {
    const c = q.charCodeAt(0);
    if (c !== NL) {
      lists.push(index.unigrams.get(c) || []);
      exactByNgram = true;
    }
  } else if (q.length === 2) {
    const c1 = q.charCodeAt(0), c2 = q.charCodeAt(1);
    if (c1 !== NL && c2 !== NL) {
      lists.push(index.bigrams.get((c1 << 16) | c2) || []);
      exactByNgram = true;
    }
  } else if (q.length >= 3) {
    const seen = new Set<number>();
    const trigramLists: number[][] = [];
    for (let i = 0; i + 2 < q.length; i++) {
      const c1 = q.charCodeAt(i), c2 = q.charCodeAt(i + 1), c3 = q.charCodeAt(i + 2);
      if (c1 === NL || c2 === NL || c3 === NL) continue;
      const key = c1 * POW32 + (c2 << 16) + c3;
      if (seen.has(key)) continue;
      seen.add(key);
      const posting = index.trigrams.get(key);
      if (!posting) return { total: 0, getPage: () => [] };
      trigramLists.push(posting);
    }
    if (trigramLists.length > 0) {
      // Intersect only the 3 rarest trigrams to avoid redundant intersections on common words
      trigramLists.sort((a, b) => a.length - b.length);
      for (let i = 0; i < Math.min(3, trigramLists.length); i++) lists.push(trigramLists[i]);
      matched = intersectSorted(lists);
      if (q.length > 3) matched = matched.filter((idx) => index.searchable[idx].includes(q));
      exactByNgram = true;
    }
  }

  if (!exactByNgram) {
    if (q.length > 0) {
      matched = lists.length > 0
        ? intersectSorted(lists).filter((idx) => index.searchable[idx].includes(q))
        : index.searchable.reduce<number[]>((acc, s, i) => (s.includes(q) ? (acc.push(i), acc) : acc), []);
    } else if (lists.length > 0) {
      matched = intersectSorted(lists);
    }
  } else if (matched === null && lists.length > 0) {
    matched = intersectSorted(lists);
  }

  const total = matched ? matched.length : index.sorted.length;
  const reverse = filters.sortOrder === 'oldest';

  return {
    total,
    getPage(page: number, perPage: number): PromptData[] {
      const start = Math.max(0, (page - 1) * perPage), end = Math.min(total, start + perPage), out: PromptData[] = [];
      for (let i = start; i < end; i++) {
        const pos = reverse ? total - 1 - i : i;
        out.push(index.sorted[matched ? matched[pos] : pos]);
      }
      return out;
    },
  };
}
