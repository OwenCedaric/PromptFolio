import React, { useState } from 'react';
import { RiCheckLine, RiDraftLine, RiFileCopyLine, RiLockLine, RiStarFill } from '@remixicon/react';
import { PromptData, PromptStatus } from '../types';
import { getOptimizedImageUrl, handleImageError, resolveCurrentVersion } from '../utils/prompt';

export const PromptCardSkeleton: React.FC<{ viewMode?: 'grid' | 'list' }> = ({ viewMode = 'grid' }) => (
  <div className={`bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden animate-pulse flex ${viewMode === 'list' ? 'flex-col md:flex-row md:h-[200px]' : 'flex-col h-[280px] p-5'}`}>
    {viewMode === 'list' && <div className="w-full h-40 md:w-48 md:h-full bg-zinc-200 dark:bg-zinc-800 shrink-0" />}
    <div className={`flex flex-col flex-1 gap-3 ${viewMode === 'list' ? 'p-5' : ''}`}>
      <div className="h-4 w-24 bg-zinc-200 dark:bg-zinc-800 rounded" />
      <div className="h-6 w-3/4 bg-zinc-200 dark:bg-zinc-800 rounded" />
      <div className="space-y-2 flex-1">
        <div className="h-3 w-full bg-zinc-200 dark:bg-zinc-800 rounded" />
        <div className="h-3 w-2/3 bg-zinc-200 dark:bg-zinc-800 rounded" />
      </div>
    </div>
  </div>
);

const PromptCard: React.FC<{
  prompt: PromptData;
  onClick: (prompt: PromptData) => void;
  onTagClick?: (tag: string) => void;
  isAuthenticated?: boolean;
  viewMode?: 'grid' | 'list';
  priority?: boolean;
}> = ({ prompt, onClick, onTagClick, isAuthenticated = false, viewMode = 'grid', priority = false }) => {
  const [copied, setCopied] = useState(false);
  const currentContent = resolveCurrentVersion(prompt).content;
  const versionNumber = prompt.versionCount ?? (prompt.versions.length || 1);
  const isDraft = prompt.status === PromptStatus.DRAFT;
  const isLocked = prompt.status === PromptStatus.PRIVATE && !isAuthenticated;
  const isGrid = viewMode === 'grid';
  const showImage = Boolean(prompt.imageUrl && !isLocked);

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isLocked || !currentContent) return;
    navigator.clipboard.writeText(currentContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const watermark = isDraft ? <RiDraftLine size={isGrid ? 140 : 120} /> : prompt.status === PromptStatus.PRIVATE ? <RiLockLine size={120} /> : <span className="text-[80px] font-bold leading-none tracking-tighter">v{versionNumber}</span>;

  const copyBtn = !isLocked && (
    <button
      type="button"
      onClick={handleCopy}
      aria-label="Copy prompt content"
      className={`relative z-20 rounded-lg border transition-all ${isGrid ? 'p-2 shadow-sm bg-white/90 dark:bg-zinc-800/90' : 'p-1.5'} ${
        copied ? 'bg-green-50 dark:bg-green-900/30 border-green-200 text-green-600' : 'border-zinc-200/80 dark:border-zinc-700/80 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
      }`}
    >
      {copied ? <RiCheckLine size={16} /> : <RiFileCopyLine size={16} />}
    </button>
  );

  return (
    <article
      className={`group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors relative rounded-2xl overflow-hidden flex ${isGrid ? 'flex-col h-[280px] p-5' : 'flex-col md:flex-row min-h-[160px]'}`}
      style={{ contentVisibility: 'auto', containIntrinsicSize: isGrid ? '280px' : '160px' }}
    >
      <a href={`/?id=${encodeURIComponent(prompt.id)}`} onClick={(e) => { e.preventDefault(); onClick(prompt); }} className="absolute inset-0 z-10" aria-label={`View prompt: ${prompt.title}`} />

      {isGrid && (
        <div className="hidden sm:block absolute -bottom-6 -right-4 text-zinc-100 dark:text-zinc-800 group-hover:text-zinc-200 dark:group-hover:text-zinc-700 transition-colors transform -rotate-12 pointer-events-none select-none z-0">
          {watermark}
        </div>
      )}

      {!isGrid && showImage && (
        <div className="w-full h-40 md:w-48 md:h-auto shrink-0 relative bg-zinc-100 dark:bg-zinc-800 border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800">
          <img src={getOptimizedImageUrl(prompt.imageUrl, 600)} alt={prompt.title} className="w-full h-full object-cover absolute inset-0" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" onError={(e) => handleImageError(e, prompt.imageUrl)} />
        </div>
      )}

      <div className={`relative z-10 flex flex-col flex-1 min-w-0 pointer-events-none ${isGrid ? 'h-full' : 'p-5'}`}>
        <div className={`flex items-center justify-between shrink-0 ${isGrid ? 'mb-3' : 'mb-2'}`}>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800">{prompt.category}</span>
            {!isGrid && prompt.isFavorite && <RiStarFill size={14} className="text-zinc-900 dark:text-zinc-100" />}
          </div>
          {isGrid ? prompt.isFavorite && <RiStarFill size={14} className="text-zinc-900 dark:text-zinc-100" /> : <span className="text-xs text-zinc-500 hidden md:block">{new Date(prompt.updatedAt).toLocaleDateString()}</span>}
        </div>

        <h3 className={`font-bold text-zinc-900 dark:text-zinc-100 mb-2 shrink-0 ${isGrid ? 'text-base line-clamp-1 group-hover:opacity-70' : 'text-lg pr-12'}`}>{prompt.title}</h3>

        {isGrid && showImage && (
          <div className="w-full h-32 mb-3 shrink-0 rounded-lg overflow-hidden bg-zinc-100 dark:bg-zinc-800 relative">
            <img src={getOptimizedImageUrl(prompt.imageUrl, 400)} alt={prompt.title} className="w-full h-full object-cover" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" width="400" height="128" onError={(e) => handleImageError(e, prompt.imageUrl)} />
          </div>
        )}

        <div className="flex-1 overflow-hidden relative mb-3 min-h-0">
          {isLocked ? (
            <div className="h-full flex flex-col items-center justify-center text-zinc-400 gap-2 bg-zinc-50/50 dark:bg-zinc-800/30 rounded-lg">
              <RiLockLine size={20} className="opacity-50" />
              <span className="text-xs uppercase tracking-widest font-bold opacity-50">Private Content</span>
            </div>
          ) : (
            <p className={`text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed opacity-90 break-words whitespace-pre-wrap ${!isGrid ? 'line-clamp-2 md:line-clamp-3' : ''}`}>{currentContent || 'No content'}</p>
          )}
          {isGrid && !isLocked && (
            <>
              <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white via-white/90 to-transparent dark:from-zinc-900 dark:via-zinc-900/90" />
              <div className="absolute bottom-0 right-0 p-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-auto">{copyBtn}</div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between mt-auto shrink-0">
          <div className="flex flex-wrap gap-2 h-7 overflow-hidden content-start pointer-events-auto">
            {(isGrid ? prompt.tags : prompt.tags.slice(0, 4)).map((tag) => (
              <button key={tag} type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onTagClick?.(tag); }} className="relative z-20 text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded hover:border-zinc-300 border border-transparent shrink-0">#{tag}</button>
            ))}
            {!isGrid && prompt.tags.length > 4 && <span className="text-xs text-zinc-400 self-center">+{prompt.tags.length - 4}</span>}
          </div>
          {!isGrid && <div className="pointer-events-auto">{copyBtn}</div>}
        </div>
      </div>
    </article>
  );
};

export default PromptCard;
