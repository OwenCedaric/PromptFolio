import React, { useEffect, useRef } from 'react';
import { RiArrowRightLine, RiMenuLine, RiPriceTag3Line } from '@remixicon/react';
import { getOptimizedImageUrl, handleImageError } from '../utils/prompt';
import { TopicSummary } from '../utils/promptIndex';
import Pagination from './Pagination';

const ITEMS_PER_PAGE = 12;

const TopicList: React.FC<{
  topics: TopicSummary[];
  currentPage: number;
  onPageChange: (page: number) => void;
  onSelectTopic: (topic: string) => void;
  onOpenSidebar?: () => void;
}> = ({ topics, currentPage, onPageChange, onSelectTopic, onOpenSidebar }) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const totalPages = Math.ceil(topics.length / ITEMS_PER_PAGE);
  const paginated = topics.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) onPageChange(1);
  }, [topics.length, totalPages]);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentPage]);

  return (
    <div className="w-full h-full flex flex-col overflow-hidden">
      <div className="md:hidden shrink-0 px-6 pt-6 pb-2 flex items-center bg-zinc-50 dark:bg-zinc-950 z-10">
        <button onClick={onOpenSidebar} className="p-2 -ml-2 text-zinc-500" aria-label="Open Sidebar"><RiMenuLine size={24} /></button>
      </div>
      <div ref={contentRef} className="flex-1 p-6 md:p-10 pt-2 md:pt-10 overflow-y-auto scrollbar-hide">
        <div className="max-w-7xl mx-auto flex flex-col min-h-full">
          <div className="mb-10 shrink-0">
            <h1 className="text-3xl font-bold text-zinc-900 dark:text-white mb-2">Topics</h1>
            <p className="text-zinc-500 dark:text-zinc-400">Curated collections of prompts grouped by theme.</p>
          </div>
          {topics.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl">
              <RiPriceTag3Line size={48} className="text-zinc-300 dark:text-zinc-700 mb-4" />
              <h3 className="text-lg font-medium text-zinc-600 dark:text-zinc-400">No Topics Found</h3>
              <p className="text-sm text-zinc-400 mt-1">Edit a prompt and add a Topic to see it here.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
                {paginated.map((topic) => (
                  <button key={topic.name} onClick={() => onSelectTopic(topic.name)} className="group relative aspect-[4/3] md:aspect-[16/9] lg:aspect-[3/4] rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 text-left transition-transform duration-300 hover:-translate-y-1 hover:shadow-xl">
                    {topic.previewImage ? (
                      <img src={getOptimizedImageUrl(topic.previewImage, 600)} alt={topic.name} className="absolute inset-0 w-full h-full object-cover transition-all duration-700 saturate-[0.6] opacity-90 group-hover:saturate-100 group-hover:opacity-100 group-hover:scale-105" loading="lazy" decoding="async" onError={(e) => handleImageError(e, topic.previewImage)} />
                    ) : (
                      <div className="absolute inset-0 bg-gradient-to-br from-zinc-200 to-zinc-300 dark:from-zinc-800 dark:to-zinc-900 opacity-50" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-6 flex flex-col justify-end">
                      <span className="text-xs font-bold text-white/60 uppercase tracking-widest mb-1">Collection</span>
                      <h3 className="text-2xl md:text-3xl font-serif font-medium text-white mb-2">{topic.name}</h3>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-sm font-medium text-white/80 bg-white/10 backdrop-blur-md px-3 py-1 rounded-full">{topic.count} Prompts</span>
                        <div className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center translate-x-4 opacity-0 group-hover:translate-x-0 group-hover:opacity-100 transition-all">
                          <RiArrowRightLine size={16} />
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
              <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={onPageChange} />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default TopicList;
