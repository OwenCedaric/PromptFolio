import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  RiArrowLeftLine, RiBookOpenLine, RiCheckLine, RiDeleteBinLine, RiEyeLine,
  RiFileCopyLine, RiFileTextLine, RiGlobalLine, RiHistoryLine, RiInformationLine,
  RiLockLine, RiLoginCircleLine, RiPencilLine, RiPriceTag3Line, RiShareLine,
  RiStarFill, RiStarLine, RiTimeLine, RemixiconComponentType,
} from '@remixicon/react';
import { Category, Copyright, PromptData, PromptStatus } from '../types';
import { getOptimizedImageUrl, handleImageError, resolveCurrentVersion } from '../utils/prompt';

const MarkdownRenderer = React.lazy(() => import('./MarkdownRenderer'));

const STATUS_META: Record<PromptStatus, [string, string, RemixiconComponentType]> = {
  [PromptStatus.PRIVATE]: ['Private', 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-500 border-red-200/50', RiLockLine],
  [PromptStatus.DRAFT]: ['Draft', 'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-500 border-yellow-200/50', RiPencilLine],
  [PromptStatus.PUBLISHED]: ['Published', 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-500 border-green-200/50', RiEyeLine],
};

const LockedBox: React.FC<{ title: string; message: string; onLogin?: () => void }> = ({ title, message, onLogin }) => (
  <div className="flex flex-col items-center justify-center h-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 text-center shadow-sm">
    <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mb-4 text-zinc-400"><RiLockLine size={24} /></div>
    <h3 className="text-sm font-bold text-zinc-900 dark:text-white mb-1">{title}</h3>
    <p className="text-xs text-zinc-500 max-w-[240px] mb-5">{message}</p>
    {onLogin && (
      <button onClick={onLogin} className="flex items-center gap-2 px-4 py-2 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-lg">
        <RiLoginCircleLine size={14} /> Admin Login
      </button>
    )}
  </div>
);

const PromptDetail: React.FC<{
  prompt: PromptData;
  onBack: () => void;
  onEdit: (prompt: PromptData) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  isAuthenticated: boolean;
  onLogin?: () => void;
  onTagClick?: (tag: string) => void;
  onAuthorClick?: (author: string) => void;
  onTopicClick?: (topic: string) => void;
}> = ({ prompt, onBack, onEdit, onDelete, onToggleFavorite, isAuthenticated, onLogin, onTagClick, onAuthorClick, onTopicClick }) => {
  const { sortedVersions, versionNumberById } = useMemo(() => {
    const chrono = [...prompt.versions].sort((a, b) => a.createdAt - b.createdAt);
    return { sortedVersions: chrono.slice().reverse(), versionNumberById: new Map(chrono.map((v, i) => [v.id, i + 1])) };
  }, [prompt.versions]);

  const [selectedVersionId, setSelectedVersionId] = useState(prompt.currentVersionId);
  const [copiedFlag, setCopiedFlag] = useState<'content' | 'link' | 'cite' | null>(null);
  const [mobileTab, setMobileTab] = useState<'info' | 'prompt'>('info');
  const isLocked = prompt.status === PromptStatus.PRIVATE && !isAuthenticated;

  useEffect(() => setSelectedVersionId(prompt.currentVersionId), [prompt.currentVersionId]);

  const viewedVersion = useMemo(() => {
    if (prompt.versions.length === 0) return resolveCurrentVersion(prompt);
    return prompt.versions.find((v) => v.id === selectedVersionId) || prompt.versions[prompt.versions.length - 1];
  }, [prompt, selectedVersionId]);

  const jsonLd = useMemo(() => {
    if (isLocked) return null;
    const baseUrl = process.env.SITE_URL || (typeof window !== 'undefined' ? window.location.origin : 'https://promptfolio.pages.dev');
    const currentUrl = typeof window !== 'undefined' ? window.location.href : `${baseUrl}/?id=${prompt.id}`;
    const oldest = sortedVersions[sortedVersions.length - 1];
    return JSON.stringify([
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Library', item: baseUrl },
          { '@type': 'ListItem', position: 2, name: prompt.category, item: `${baseUrl}/?category=${encodeURIComponent(prompt.category)}` },
          { '@type': 'ListItem', position: 3, name: prompt.title },
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': prompt.category === Category.CODING ? 'TechArticle' : 'CreativeWork',
        headline: prompt.title,
        name: prompt.title,
        description: prompt.description || `A comprehensive ${prompt.category} prompt for AI models.`,
        image: prompt.imageUrl ? [prompt.imageUrl] : undefined,
        datePublished: new Date(oldest?.createdAt || prompt.updatedAt || Date.now()).toISOString(),
        dateModified: new Date(prompt.updatedAt || Date.now()).toISOString(),
        license: prompt.copyright && prompt.copyright !== Copyright.NONE ? prompt.copyright : undefined,
        author: prompt.author ? { '@type': 'Person', name: prompt.author } : { '@type': 'Organization', name: 'PromptFolio', url: baseUrl },
        keywords: prompt.tags.join(', '),
        genre: prompt.category,
        version: String(prompt.versionCount ?? (sortedVersions.length || 1)),
        mainEntityOfPage: { '@type': 'WebPage', '@id': currentUrl },
      },
    ]).replace(/</g, '\\u003c');
  }, [prompt, sortedVersions, isLocked]);

  const copyText = (kind: 'content' | 'link' | 'cite', text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedFlag(kind);
    setTimeout(() => setCopiedFlag((curr) => (curr === kind ? null : curr)), 2000);
  };

  const handleCite = () => {
    const url = `${window.location.origin}/?id=${encodeURIComponent(prompt.id)}`;
    copyText('cite', `"${prompt.title}" ${prompt.author ? `by ${prompt.author}. ` : ''}PromptFolio, ${new Date(prompt.updatedAt).getFullYear()}. ${url}`);
  };

  const [statusLabel, statusCls, StatusIcon] = STATUS_META[prompt.status] || STATUS_META[PromptStatus.PUBLISHED];
  const highlightedParts = useMemo(() => viewedVersion.content.split(/(\{\{[^}]+\}\}|\[[^\]]+\])/g), [viewedVersion.content]);

  const actionBtns = (compact: boolean) => (
    <div className={`flex items-center ${compact ? 'gap-2' : 'gap-3'}`}>
      <button onClick={handleCite} title="Cite Prompt" className={compact ? `p-2 rounded-full ${copiedFlag === 'cite' ? 'text-green-600 bg-green-50' : 'text-zinc-400'}` : `flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border ${copiedFlag === 'cite' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'}`}>
        {copiedFlag === 'cite' ? <RiCheckLine size={compact ? 20 : 16} /> : <RiFileTextLine size={compact ? 20 : 16} />}
        {!compact && <span>{copiedFlag === 'cite' ? 'Citation Copied' : 'Cite'}</span>}
      </button>
      <button onClick={() => copyText('link', window.location.href)} title="Share Link" className={compact ? `p-2 rounded-full ${copiedFlag === 'link' ? 'text-green-600 bg-green-50' : 'text-zinc-400'}` : `flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border ${copiedFlag === 'link' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'}`}>
        {copiedFlag === 'link' ? <RiCheckLine size={compact ? 20 : 16} /> : <RiShareLine size={compact ? 20 : 16} />}
        {!compact && <span>{copiedFlag === 'link' ? 'Link Copied' : 'Share'}</span>}
      </button>
      {isAuthenticated && (
        <>
          <button onClick={() => onToggleFavorite(prompt.id)} aria-label="Toggle Favorite" className={`p-2 rounded-full ${prompt.isFavorite ? 'text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800' : 'text-zinc-400'}`}>
            {prompt.isFavorite ? <RiStarFill size={20} /> : <RiStarLine size={20} />}
          </button>
          {!compact && (
            <button type="button" onClick={() => onDelete(prompt.id)} className="px-3 py-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg flex items-center gap-2 text-sm font-medium">
              <RiDeleteBinLine size={18} /> Delete
            </button>
          )}
          <button onClick={() => onEdit(prompt)} className={compact ? 'px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-200/50 dark:bg-zinc-800' : 'flex items-center gap-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 px-4 py-1.5 rounded-lg text-sm font-medium shadow-sm'}>
            {!compact && <RiPencilLine size={16} />} Edit
          </button>
        </>
      )}
    </div>
  );

  return (
    <article className="h-full flex flex-col bg-zinc-50/50 dark:bg-zinc-950/50 relative overflow-hidden">
      {jsonLd && createPortal(<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />, document.head)}

      <div className="flex-1 overflow-hidden relative min-h-0">
        <div className="lg:hidden shrink-0 px-6 pt-6 pb-4 bg-zinc-50/95 dark:bg-zinc-950/95 border-b border-zinc-200/50 dark:border-zinc-800/50 z-20 backdrop-blur-sm sticky top-0">
          <div className="flex items-center justify-between">
            <button onClick={onBack} aria-label="Go Back" className="p-2 -ml-2 text-zinc-500 rounded-full"><RiArrowLeftLine size={20} /></button>
            {actionBtns(true)}
          </div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-white mt-2 line-clamp-2">{prompt.title}</h1>
        </div>

        <div className="h-full max-w-[1920px] mx-auto lg:grid lg:grid-cols-12 lg:divide-x lg:divide-zinc-200 dark:lg:divide-zinc-800">
          <section className={`lg:col-span-7 h-full flex flex-col overflow-hidden ${mobileTab === 'prompt' ? 'hidden lg:flex' : 'flex'}`}>
            <div className="hidden lg:block shrink-0 px-10 pt-10 pb-6 border-b border-zinc-200/50 dark:border-zinc-800/50">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-4">
                  <button onClick={onBack} aria-label="Go Back" className="p-2 -ml-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full"><RiArrowLeftLine size={20} /></button>
                  <span className="text-sm font-medium text-zinc-500">Prompt Details</span>
                </div>
                {actionBtns(false)}
              </div>
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <span className="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">{prompt.category}</span>
                {prompt.topic && (
                  <button onClick={() => onTopicClick?.(prompt.topic!)} className="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700 flex items-center gap-1">
                    <RiBookOpenLine size={12} /> {prompt.topic}
                  </button>
                )}
                <span className={`px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider border flex items-center gap-1 ${statusCls}`}><StatusIcon size={12} /> {statusLabel}</span>
                <span className="text-xs text-zinc-500 flex items-center gap-1"><RiTimeLine size={12} /> Updated {new Date(prompt.updatedAt).toLocaleDateString()}</span>
              </div>
              <h1 className="text-4xl font-bold text-zinc-900 dark:text-white leading-tight line-clamp-3">{prompt.title}</h1>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-10 pt-4 md:pt-8 pb-32 lg:pb-10 space-y-8 no-scrollbar">
              {prompt.imageUrl && !isLocked && (
                <div className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 shadow-sm bg-zinc-100 dark:bg-zinc-900">
                  <img src={getOptimizedImageUrl(prompt.imageUrl, 1200)} alt={`${prompt.title} Case Example`} className="w-full h-auto block" loading="lazy" decoding="async" onError={(e) => handleImageError(e, prompt.imageUrl)} />
                </div>
              )}

              {isLocked ? (
                <LockedBox title="Private Description" message="The description and context are restricted." onLogin={onLogin} />
              ) : prompt.description ? (
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 md:p-8 shadow-sm">
                  <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider flex items-center gap-2 mb-6"><RiInformationLine size={14} /> Description</h3>
                  <Suspense fallback={<div className="h-20 animate-pulse bg-zinc-100 dark:bg-zinc-800 rounded" />}>
                    <MarkdownRenderer content={prompt.description} />
                  </Suspense>
                </div>
              ) : null}

              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-4 flex items-center gap-2"><RiPriceTag3Line size={14} /> Tags</h3>
                <div className="flex flex-wrap gap-2">
                  {prompt.tags.length > 0 ? prompt.tags.map((tag) => (
                    <button key={tag} onClick={() => onTagClick?.(tag)} className="bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-xs px-3 py-1.5 rounded-lg font-medium hover:bg-zinc-100">#{tag}</button>
                  )) : <span className="text-xs text-zinc-400 italic">No tags added</span>}
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-4 flex items-center gap-2"><RiGlobalLine size={14} /> Metadata & Rights</h3>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-6">
                  {prompt.author && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs text-zinc-500 uppercase font-semibold">Author</span>
                      <button onClick={() => onAuthorClick?.(prompt.author!)} className="text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:underline text-left">{prompt.author}</button>
                    </div>
                  )}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-zinc-500 uppercase font-semibold">License</span>
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{prompt.copyright || 'None'}</span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-zinc-500 uppercase font-semibold">Version History</span>
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{prompt.versionCount ?? (prompt.versions.length || 1)} versions</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className={`lg:col-span-5 h-full bg-zinc-50 dark:bg-zinc-950/50 px-4 md:px-8 py-6 md:py-8 flex flex-col overflow-hidden ${mobileTab === 'info' ? 'hidden lg:flex' : 'flex'}`}>
            <div className="flex items-center justify-between mb-3 gap-3 shrink-0">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2"><span className="w-2 h-2 bg-zinc-900 dark:bg-white rounded-full" /> Prompt Content</h3>
              {!isLocked && (
                <div className="flex items-center gap-0.5 bg-white dark:bg-zinc-900 p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-sm">
                  {sortedVersions.length > 0 && (
                    <>
                      <div className="relative flex items-center">
                        <select value={selectedVersionId} onChange={(e) => setSelectedVersionId(e.target.value)} className="bg-transparent text-xs font-medium text-zinc-600 dark:text-zinc-300 py-1 pl-2 pr-6 outline-none cursor-pointer appearance-none">
                          {sortedVersions.map((v) => (
                            <option key={v.id} value={v.id} className="bg-white dark:bg-zinc-900">v{versionNumberById.get(v.id) ?? 1} — {new Date(v.createdAt).toLocaleDateString()}</option>
                          ))}
                        </select>
                        <RiHistoryLine size={12} className="text-zinc-400 absolute right-2 pointer-events-none" />
                      </div>
                      <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />
                    </>
                  )}
                  <button onClick={() => copyText('content', viewedVersion.content || '')} className={`text-xs flex items-center gap-1.5 px-2.5 py-1 rounded-md ${copiedFlag === 'content' ? 'bg-green-50 text-green-700' : 'text-zinc-600 hover:bg-zinc-100'}`}>
                    {copiedFlag === 'content' ? <RiCheckLine size={14} /> : <RiFileCopyLine size={14} />}
                    <span>{copiedFlag === 'content' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>

            {isLocked ? (
              <LockedBox title="Private Prompt" message="Please login to view content." onLogin={onLogin} />
            ) : (
              <div className="flex-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden flex flex-col">
                <div className="h-8 bg-zinc-50/50 dark:bg-zinc-800/30 border-b border-zinc-100 dark:border-zinc-800 flex items-center px-4 justify-between shrink-0">
                  <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest">SOURCE</span>
                  <span className="text-xs font-mono text-zinc-400">{viewedVersion.content.length} CHARS</span>
                </div>
                <div className="flex-1 p-6 overflow-y-auto scrollbar-thin">
                  <pre className="font-mono text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap break-words">
                    {highlightedParts.map((part, idx) =>
                      (part.startsWith('{{') && part.endsWith('}}')) || (part.startsWith('[') && part.endsWith(']')) ? (
                        <span key={idx} className="inline-block mx-0.5 px-1.5 py-0.5 rounded-md bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-semibold border border-zinc-300 dark:border-zinc-600 text-[0.9em]">{part}</span>
                      ) : (
                        <span key={idx}>{part}</span>
                      )
                    )}
                  </pre>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      <nav className="lg:hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pb-[env(safe-area-inset-bottom)] bg-zinc-900/90 dark:bg-zinc-800/90 backdrop-blur-md text-white p-1.5 rounded-full flex shadow-2xl border border-white/10">
        {(['info', 'prompt'] as const).map((tab) => (
          <button key={tab} onClick={() => setMobileTab(tab)} className={`px-6 py-2.5 rounded-full text-xs font-medium flex items-center gap-2 ${mobileTab === tab ? 'bg-white text-black shadow-sm' : 'text-zinc-400'}`}>
            {tab === 'info' ? <RiInformationLine size={16} /> : <RiFileTextLine size={16} />}
            {tab === 'info' ? 'Info' : 'Prompt'}
          </button>
        ))}
      </nav>
    </article>
  );
};

export default PromptDetail;
