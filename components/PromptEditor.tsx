import React, { useMemo, useState } from 'react';
import {
  RiArrowDownSLine, RiArrowLeftLine, RiCheckboxBlankCircleLine, RiCheckboxCircleFill,
  RiCloseLine, RiDeleteBinLine, RiErrorWarningLine, RiFileTextLine, RiHashtag,
  RiHistoryLine, RiImage2Line, RiLoader4Line, RiMagicLine, RiPriceTag3Line,
  RiSave3Line, RiSettings3Line, RiShieldCheckLine, RiToggleLine, RiUser3Line, RemixiconComponentType,
} from '@remixicon/react';
import { Category, Copyright, PromptData, PromptStatus, PromptVersion } from '../types';
import { getAuthHeaders, isSafeHttpUrl, resolveCurrentVersion } from '../utils/prompt';

const newId = (): string =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

async function postAi<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(`/api/ai/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `AI request failed (${res.status})`);
  return data as T;
}

const inputCls = 'w-full text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 outline-none focus:border-zinc-400 text-zinc-900 dark:text-zinc-100';

const SelectField: React.FC<{ label: string; value: string; options: string[]; onChange: (v: string) => void; Icon: RemixiconComponentType }> = ({
  label, value, options, onChange, Icon,
}) => (
  <div className="space-y-1">
    <label className="text-xs text-zinc-500 uppercase font-semibold">{label}</label>
    <div className="relative flex items-center">
      <Icon size={16} className="absolute left-3 text-zinc-400 pointer-events-none" />
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} pl-9 pr-8 appearance-none cursor-pointer`}>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      <RiArrowDownSLine size={16} className="absolute right-2.5 text-zinc-400 pointer-events-none" />
    </div>
  </div>
);

const PromptEditor: React.FC<{
  initialData?: PromptData | null;
  onSave: (data: PromptData) => Promise<void> | void;
  onDelete: (id: string) => void;
  onCancel: () => void;
  existingAuthors?: string[];
  existingTags?: string[];
  existingTopics?: string[];
}> = ({ initialData, onSave, onDelete, onCancel, existingAuthors = [], existingTags = [], existingTopics = [] }) => {
  const initialVersions = useMemo<PromptVersion[]>(() => {
    if (initialData?.versions?.length) return initialData.versions;
    if (initialData) {
      const curr = resolveCurrentVersion(initialData);
      return [{ id: curr.id || newId(), content: curr.content, createdAt: initialData.updatedAt || Date.now(), note: 'Initial Draft' }];
    }
    return [{ id: newId(), content: '', createdAt: Date.now(), note: 'Initial Draft' }];
  }, [initialData]);

  const initialVer = initialVersions.find((v) => v.id === initialData?.currentVersionId) || initialVersions[initialVersions.length - 1];

  const [promptId] = useState(() => initialData?.id || newId());
  const [title, setTitle] = useState(initialData?.title || '');
  const [content, setContent] = useState(initialVer.content);
  const [description, setDescription] = useState(initialData?.description || '');
  const [category, setCategory] = useState<Category>(initialData?.category || Category.OTHER);
  const [status, setStatus] = useState<PromptStatus>(initialData?.status || PromptStatus.PUBLISHED);
  const [copyright, setCopyright] = useState<Copyright>(initialData?.copyright || Copyright.CC_BY_NC);
  const [author, setAuthor] = useState(initialData?.author || '');
  const [topic, setTopic] = useState(initialData?.topic || '');
  const [tags, setTags] = useState<string[]>(initialData?.tags || []);
  const [imageUrl, setImageUrl] = useState(initialData?.imageUrl || '');
  const [versions, setVersions] = useState<PromptVersion[]>(initialVersions);
  const [activeVersionId, setActiveVersionId] = useState(initialVer.id);
  const [tagInput, setTagInput] = useState('');
  const [saveAsNewVersion, setSaveAsNewVersion] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [aiTask, setAiTask] = useState<'optimize' | 'tags' | 'desc' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'settings' | 'prompt'>('settings');
  const [confirmDeleteVerId, setConfirmDeleteVerId] = useState<string | null>(null);

  const sortedVersions = useMemo(() => [...versions].sort((a, b) => b.createdAt - a.createdAt), [versions]);
  const versionNumMap = useMemo(() => new Map(versions.map((v, i) => [v.id, i + 1])), [versions]);

  const handleDeleteVersion = (verId: string) => {
    const rest = versions.filter((v) => v.id !== verId);
    const next = rest.length ? [...rest].sort((a, b) => b.createdAt - a.createdAt)[0] : { id: newId(), content: '', createdAt: Date.now(), note: 'Restart' };
    setVersions(rest.length ? rest : [next]);
    setActiveVersionId(next.id);
    setContent(next.content);
    setConfirmDeleteVerId(null);
  };

  const handleAddTag = (raw: string) => {
    const clean = raw.trim();
    if (clean && !tags.some((t) => t.toLowerCase() === clean.toLowerCase())) setTags([...tags, clean]);
    setTagInput('');
  };

  const handleAI = async (action: 'optimize' | 'tags' | 'desc') => {
    setAiTask(action);
    setErrorMsg(null);
    try {
      if (action === 'optimize' && content) setContent((await postAi<{ text?: string }>('optimize', { prompt: content })).text || content);
      else if (action === 'desc' && content) setDescription((await postAi<{ text?: string }>('generate-description', { content })).text || '');
      else if (action === 'tags' && (title || description)) {
        const res = await postAi<unknown>('suggest-tags', { title, description });
        const existing = new Set(tags.map((t) => t.toLowerCase()));
        const next = Array.isArray(res) ? res.filter((t): t is string => typeof t === 'string' && Boolean(t.trim()) && !existing.has(t.trim().toLowerCase())) : [];
        setTags([...tags, ...next]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI request failed');
    } finally {
      setAiTask(null);
    }
  };

  const handleSave = async () => {
    if (isSaving) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) return setErrorMsg('Please enter a title for your prompt.');
    setErrorMsg(null);

    let finalVersions = versions;
    let finalVersionId = activeVersionId;
    if (saveAsNewVersion) {
      const active = versions.find((v) => v.id === activeVersionId);
      if (!active || active.content !== content) {
        const maxNum = versions.reduce((m, v) => Math.max(m, /^v(\d+)$/.test(v.note || '') ? Number(v.note!.slice(1)) : 0), versions.length);
        finalVersionId = newId();
        finalVersions = [...versions, { id: finalVersionId, content, createdAt: Date.now(), note: `v${maxNum + 1}` }];
      }
    } else {
      finalVersions = versions.map((v) => (v.id === activeVersionId ? { ...v, content } : v));
    }

    setIsSaving(true);
    try {
      await onSave({
        id: promptId, title: cleanTitle, description, category, status, copyright,
        author: author.trim(), topic: topic.trim(), tags: tags.map((t) => t.trim()).filter(Boolean),
        imageUrl: imageUrl.trim(), versions: finalVersions, currentVersionId: finalVersionId,
        currentContent: content, versionCount: finalVersions.length, updatedAt: Date.now(), isFavorite: initialData?.isFavorite || false,
      });
      setSaveAsNewVersion(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save prompt');
    } finally {
      setIsSaving(false);
    }
  };

  const safeImg = imageUrl && (imageUrl.startsWith('/') || isSafeHttpUrl(imageUrl)) ? imageUrl : '';

  return (
    <div className="h-full flex flex-col bg-zinc-50/50 dark:bg-zinc-950/50 relative overflow-hidden">
      {confirmDeleteVerId && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-[2px]">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-xl shadow-xl border border-zinc-200 dark:border-zinc-800 max-w-xs w-full mx-4 flex flex-col items-center text-center">
            <RiErrorWarningLine className="text-red-500 mb-3" size={32} />
            <h4 className="text-sm font-semibold mb-1">Delete Version?</h4>
            <p className="text-xs text-zinc-500 mb-4">Remove this version from history. Click Save to persist.</p>
            <div className="flex gap-2 w-full">
              <button onClick={() => setConfirmDeleteVerId(null)} className="flex-1 py-2 bg-zinc-100 dark:bg-zinc-800 text-xs font-medium rounded-lg">Cancel</button>
              <button onClick={() => handleDeleteVersion(confirmDeleteVerId)} className="flex-1 py-2 bg-red-500 text-white text-xs font-medium rounded-lg">Delete</button>
            </div>
          </div>
        </div>
      )}

      <div className="shrink-0 border-b border-zinc-200/50 dark:border-zinc-800/50 bg-zinc-50/50 dark:bg-zinc-950/50 z-20">
        <div className="max-w-[1920px] mx-auto px-4 md:px-10 py-3 md:py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button onClick={onCancel} aria-label="Cancel" className="p-2 -ml-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full"><RiArrowLeftLine size={20} /></button>
            <span className="text-sm font-medium text-zinc-500 hidden lg:block">{initialData ? 'Edit Prompt' : 'Create New Prompt'}</span>
          </div>
          <div className="flex items-center gap-2 md:gap-4">
            {initialData && (
              <>
                <button type="button" onClick={() => onDelete(initialData.id)} className="flex items-center px-2 py-1 gap-1 text-red-500 hover:bg-red-50 rounded-lg text-xs font-medium">
                  <RiDeleteBinLine size={16} /><span className="hidden md:inline">Delete</span>
                </button>
                <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-800" />
              </>
            )}
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
              <input type="checkbox" checked={saveAsNewVersion} onChange={(e) => setSaveAsNewVersion(e.target.checked)} className="hidden" />
              {saveAsNewVersion ? <RiCheckboxCircleFill size={16} /> : <RiCheckboxBlankCircleLine size={16} className="text-zinc-400" />}
              <span className="hidden sm:inline">Save as new version</span>
              <span className="sm:hidden">New Ver.</span>
            </label>
            <button type="button" onClick={handleSave} disabled={isSaving} className="flex items-center gap-1.5 bg-zinc-900 dark:bg-white text-white dark:text-black px-4 py-1.5 md:py-2 rounded-lg text-xs md:text-sm font-medium disabled:opacity-60">
              {isSaving ? <RiLoader4Line size={16} className="animate-spin" /> : <RiSave3Line size={16} />}
              <span>{isSaving ? 'Saving...' : 'Save'}</span>
            </button>
          </div>
        </div>
        {errorMsg && <div className="max-w-[1920px] mx-auto px-4 md:px-10 pb-3 text-xs font-medium text-red-600">{errorMsg}</div>}
      </div>

      <div className="flex-1 overflow-hidden min-h-0">
        <div className="h-full max-w-[1920px] mx-auto lg:grid lg:grid-cols-12 lg:divide-x lg:divide-zinc-200 dark:lg:divide-zinc-800">
          <div className={`lg:col-span-7 h-full flex flex-col overflow-hidden ${mobileTab === 'prompt' ? 'hidden lg:flex' : 'flex'}`}>
            <div className="shrink-0 border-b border-zinc-200/50 dark:border-zinc-800/50 px-5 md:px-10 py-5 md:py-8">
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Enter Prompt Title..." className="w-full text-2xl md:text-4xl font-bold text-zinc-900 dark:text-white placeholder:text-zinc-300 border-none outline-none bg-transparent p-0" />
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-10 space-y-6 pb-32 lg:pb-10 scrollbar-hide">
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Properties</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-500 uppercase font-semibold">Author</label>
                    <div className="relative flex items-center">
                      <RiUser3Line size={14} className="absolute left-3 text-zinc-400 pointer-events-none" />
                      <input list="pf-authors" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Creator Name" className={`${inputCls} pl-9`} />
                      <datalist id="pf-authors">{existingAuthors.map((a) => <option key={a} value={a} />)}</datalist>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-500 uppercase font-semibold">Topic (Optional)</label>
                    <div className="relative flex items-center">
                      <RiHashtag size={14} className="absolute left-3 text-zinc-400 pointer-events-none" />
                      <input list="pf-topics" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Portrait, Landscape" className={`${inputCls} pl-9`} />
                      <datalist id="pf-topics">{existingTopics.map((t) => <option key={t} value={t} />)}</datalist>
                    </div>
                  </div>
                </div>
                <SelectField label="Category" value={category} options={Object.values(Category)} onChange={(v) => setCategory(v as Category)} Icon={RiPriceTag3Line} />
                <div className="grid grid-cols-2 gap-4">
                  <SelectField label="Status" value={status} options={Object.values(PromptStatus)} onChange={(v) => setStatus(v as PromptStatus)} Icon={RiToggleLine} />
                  <SelectField label="License" value={copyright} options={Object.values(Copyright)} onChange={(v) => setCopyright(v as Copyright)} Icon={RiShieldCheckLine} />
                </div>
              </div>

              <div className="flex items-center gap-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2 px-4">
                <RiImage2Line size={16} className="text-zinc-400" />
                <input type="text" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Case / Example Image URL (Optional)" className="flex-1 text-sm bg-transparent border-none outline-none" />
              </div>
              {safeImg && <img src={safeImg} alt="Preview" className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800" onError={(e) => (e.currentTarget.style.display = 'none')} />}

              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 flex flex-col min-h-[260px]">
                <div className="flex justify-between items-center mb-4">
                  <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Description / Context</label>
                  <button type="button" onClick={() => handleAI('desc')} disabled={aiTask !== null || !content} className="flex items-center gap-1.5 text-xs font-medium bg-zinc-50 dark:bg-zinc-800 px-2 py-1 rounded disabled:opacity-50">
                    {aiTask === 'desc' ? <RiLoader4Line className="animate-spin" size={12} /> : <RiMagicLine size={12} />} Auto-Generate
                  </button>
                </div>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the purpose or context (Markdown supported)..." className="flex-1 w-full text-sm bg-transparent border-none p-0 outline-none resize-none leading-relaxed font-mono" />
              </div>

              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Tags</h3>
                  <button type="button" onClick={() => handleAI('tags')} disabled={aiTask !== null || (!title && !description)} className="text-xs text-zinc-500 flex items-center gap-1 disabled:opacity-50">
                    {aiTask === 'tags' ? <RiLoader4Line className="animate-spin" size={10} /> : <RiMagicLine size={10} />} Auto
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {tags.map((t) => (
                    <span key={t} className="bg-zinc-100 dark:bg-zinc-800 text-xs px-2 py-1 rounded-md flex items-center gap-1">
                      {t}
                      <button type="button" onClick={() => setTags(tags.filter((x) => x !== t))} aria-label={`Remove ${t}`} className="text-zinc-400 hover:text-red-500"><RiCloseLine size={12} /></button>
                    </span>
                  ))}
                </div>
                <input
                  list="pf-tags"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && tagInput.trim()) { e.preventDefault(); handleAddTag(tagInput); } }}
                  placeholder="Type tag & hit Enter..."
                  className={inputCls}
                />
                <datalist id="pf-tags">{existingTags.filter((t) => !tags.includes(t)).map((t) => <option key={t} value={t} />)}</datalist>
              </div>
            </div>
          </div>

          <div className={`lg:col-span-5 h-full bg-zinc-50 dark:bg-zinc-950/50 px-4 md:px-8 py-6 md:py-8 flex flex-col overflow-hidden ${mobileTab === 'settings' ? 'hidden lg:flex' : 'flex'}`}>
            <div className="flex justify-between items-center mb-3 shrink-0">
              <h3 className="text-sm font-semibold flex items-center gap-2"><span className="w-2 h-2 bg-zinc-900 dark:bg-white rounded-full" /> Prompt Content</h3>
              <button type="button" onClick={() => handleAI('optimize')} disabled={aiTask !== null || !content} className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 px-3 py-1.5 rounded-lg disabled:opacity-50">
                {aiTask === 'optimize' ? <RiLoader4Line className="animate-spin" size={14} /> : <RiMagicLine size={14} />} AI Refine
              </button>
            </div>
            <div className="flex-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden flex flex-col">
              <div className="h-10 bg-zinc-50 dark:bg-zinc-800/30 border-b border-zinc-100 dark:border-zinc-800 flex items-center px-4 justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <div className="relative flex items-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1">
                    <RiHistoryLine size={12} className="text-zinc-400" />
                    <select value={activeVersionId} onChange={(e) => { const v = versions.find((x) => x.id === e.target.value); if (v) { setActiveVersionId(v.id); setContent(v.content); } }} className="bg-transparent text-xs font-medium ml-1.5 outline-none appearance-none pr-6">
                      {sortedVersions.map((v) => <option key={v.id} value={v.id}>Editing: v{versionNumMap.get(v.id) ?? 1} {v.note ? `(${v.note})` : ''}</option>)}
                    </select>
                    <RiArrowDownSLine size={12} className="absolute right-2 pointer-events-none text-zinc-400" />
                  </div>
                  {versions.length > 1 && (
                    <button type="button" onClick={() => setConfirmDeleteVerId(activeVersionId)} className="p-1.5 text-zinc-400 hover:text-red-500 rounded" title="Delete version"><RiDeleteBinLine size={14} /></button>
                  )}
                </div>
                <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest">EDITOR</span>
              </div>
              <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write your prompt here..." className="w-full flex-1 bg-transparent font-mono text-sm p-6 pb-32 lg:pb-6 border-none outline-none resize-none leading-relaxed" />
            </div>
          </div>
        </div>
      </div>

      <div className="lg:hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-zinc-900/90 text-white p-1.5 rounded-full flex shadow-2xl border border-white/10">
        {(['settings', 'prompt'] as const).map((tab) => (
          <button key={tab} type="button" onClick={() => setMobileTab(tab)} className={`px-6 py-2.5 rounded-full text-xs font-medium flex items-center gap-2 ${mobileTab === tab ? 'bg-white text-black' : 'text-zinc-400'}`}>
            {tab === 'settings' ? <RiSettings3Line size={16} /> : <RiFileTextLine size={16} />}
            {tab === 'settings' ? 'Settings' : 'Prompt'}
          </button>
        ))}
      </div>
    </div>
  );
};

export default PromptEditor;
