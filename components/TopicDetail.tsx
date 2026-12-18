import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RiArrowLeftLine, RiArrowRightLine, RiCheckLine, RiFileCopyLine } from '@remixicon/react';
import { PromptData } from '../types';
import { getOptimizedImageUrl, handleImageError, resolveCurrentVersion } from '../utils/prompt';

const SHAPES = [
  'rounded-tl-[4rem] rounded-br-[4rem] rounded-tr-none rounded-bl-none',
  'rounded-tr-[4rem] rounded-bl-[4rem] rounded-tl-none rounded-br-none',
  'rounded-l-[4rem] rounded-r-none',
  'rounded-r-[4rem] rounded-l-none',
];

const MagazineItem: React.FC<{ prompt: PromptData; index: number; onViewDetail: (p: PromptData) => void }> = ({ prompt, index, onViewDetail }) => {
  const [copied, setCopied] = useState(false);
  const content = resolveCurrentVersion(prompt).content;
  const isEven = index % 2 === 0;
  const shapeClass = SHAPES[index % SHAPES.length];

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!content) return;
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-full min-h-[80vh] flex flex-col md:flex-row relative group overflow-hidden">
      <div className={`relative w-full md:min-h-full flex items-center justify-center p-6 md:p-12 ${isEven ? 'md:w-[55%] md:order-1' : 'md:w-[60%] md:order-2'}`}>
        <div className={`hidden md:block absolute top-0 bottom-0 w-px bg-zinc-200 dark:bg-zinc-800 ${isEven ? 'right-0' : 'left-0'}`} />
        <div className="relative z-10 w-full flex justify-center">
          {prompt.imageUrl ? (
            <div className={`relative overflow-hidden bg-zinc-100 dark:bg-zinc-800 ring-1 ring-zinc-900/5 shadow-[8px_8px_0px_0px_rgba(24,24,27,0.1)] dark:shadow-[8px_8px_0px_0px_rgba(255,255,255,0.15)] ${shapeClass}`}>
              <img src={getOptimizedImageUrl(prompt.imageUrl, 800)} alt={prompt.title} className="w-full h-auto md:w-auto md:max-w-full md:max-h-[85vh] object-contain block" loading="lazy" decoding="async" onError={(e) => handleImageError(e, prompt.imageUrl)} />
            </div>
          ) : (
            <div className={`w-full aspect-[3/4] md:max-w-md bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center text-zinc-300 dark:text-zinc-700 ${shapeClass}`}>
              <span className="text-8xl font-serif italic opacity-20">{index + 1}</span>
            </div>
          )}
        </div>
        <div className={`absolute text-[6rem] md:text-[12rem] leading-none font-serif font-black stroke-text opacity-10 select-none pointer-events-none ${isEven ? '-left-2 bottom-0' : '-right-2 top-0'}`}>
          {String(index + 1).padStart(2, '0')}
        </div>
      </div>

      <div className={`relative w-full flex flex-col justify-center p-8 md:p-16 lg:p-24 ${isEven ? 'md:w-[45%] md:order-2' : 'md:w-[40%] md:order-1'}`}>
        <div className="flex flex-col gap-6 md:gap-10 max-w-lg mx-auto md:mx-0">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-zinc-400 mb-2 block">{prompt.category}</span>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif font-medium leading-[1.1] text-zinc-900 dark:text-white">{prompt.title}</h2>
          </div>
          <div className="w-16 h-px bg-zinc-900 dark:bg-zinc-100 opacity-20" />
          <div className="text-sm md:text-base leading-loose text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap line-clamp-[10] md:line-clamp-[15]">{content}</div>
          <div className="mt-4 pt-6 border-t border-zinc-100 dark:border-zinc-800/50 flex items-center justify-between gap-4">
            <button onClick={handleCopy} aria-label="Copy prompt content" className={`flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-bold uppercase tracking-wider ${copied ? 'bg-green-50 border-green-200 text-green-700' : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:border-zinc-900'}`}>
              {copied ? <RiCheckLine size={14} /> : <RiFileCopyLine size={14} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button onClick={() => onViewDetail(prompt)} className="group/btn flex items-center gap-3 text-sm uppercase tracking-widest font-bold text-zinc-900 dark:text-white p-2">
              Explore Detail
              <span className="bg-zinc-900 dark:bg-white text-white dark:text-black rounded-full p-1 transition-transform group-hover/btn:translate-x-2"><RiArrowRightLine size={14} /></span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const TopicDetail: React.FC<{
  topic: string;
  prompts: PromptData[];
  onBack: () => void;
  onViewDetail: (prompt: PromptData, scrollPos: number) => void;
  isAuthenticated?: boolean;
  initialScrollPos?: number;
}> = ({ topic, prompts, onBack, onViewDetail, initialScrollPos = 0 }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const coverImage = useMemo(() => {
    for (let i = prompts.length - 1; i >= 0; i--) if (prompts[i].imageUrl) return prompts[i].imageUrl;
    return undefined;
  }, [prompts]);

  useLayoutEffect(() => {
    if (containerRef.current && initialScrollPos > 0) containerRef.current.scrollTop = initialScrollPos;
  }, [initialScrollPos]);

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-zinc-950 flex flex-col overflow-hidden font-sans">
      <div className="absolute top-0 left-0 right-0 z-50 p-6 md:p-10 pointer-events-none mix-blend-difference text-white">
        <button onClick={onBack} aria-label="Go Back" className="pointer-events-auto flex items-center gap-2 group p-2">
          <div className="p-2 border border-current rounded-full group-hover:-translate-x-1 transition-transform"><RiArrowLeftLine size={20} /></div>
          <span className="hidden md:block font-bold tracking-wider text-sm uppercase">Back</span>
        </button>
      </div>
      <div ref={containerRef} className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-hide">
        <div className={`w-full flex flex-col items-center justify-center relative pb-10 md:pb-20 overflow-hidden ${coverImage ? 'min-h-[70vh] md:min-h-[85vh] bg-zinc-900' : 'min-h-[50vh] bg-zinc-50 dark:bg-zinc-950'}`}>
          {coverImage && (
            <div className="absolute inset-0 z-0 pointer-events-none">
              <img src={getOptimizedImageUrl(coverImage, 1200)} alt={`${topic} Cover`} className="w-full h-full object-cover opacity-60 scale-105" loading="eager" fetchPriority="high" onError={(e) => handleImageError(e, coverImage)} />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-900/50 to-transparent" />
            </div>
          )}
          <div className="relative z-10 text-center px-4 max-w-5xl mx-auto">
            <span className={`inline-block py-1 px-3 border rounded-full text-xs font-bold uppercase tracking-[0.2em] mb-6 ${coverImage ? 'border-white/30 text-white/90' : 'border-zinc-300 text-zinc-500'}`}>Curated Collection</span>
            <h1 className={`text-6xl md:text-8xl lg:text-[9rem] font-serif font-medium tracking-tight mb-6 leading-[0.9] ${coverImage ? 'text-white' : 'text-zinc-900 dark:text-white'}`}>{topic}</h1>
            <p className={`text-base md:text-xl max-w-lg mx-auto font-light ${coverImage ? 'text-zinc-200' : 'text-zinc-500'}`}>A curated collection of {prompts.length} high-quality prompt{prompts.length !== 1 ? 's' : ''}.</p>
          </div>
        </div>

        <div className="flex flex-col gap-24 md:gap-40 pb-32">
          {prompts.map((p, idx) => <MagazineItem key={p.id} prompt={p} index={idx} onViewDetail={(item) => onViewDetail(item, containerRef.current?.scrollTop || 0)} />)}
        </div>

        <div className="min-h-[30vh] flex flex-col justify-center px-8 md:px-24 pb-20 pt-20">
          <div className="w-full border-t border-zinc-200 dark:border-zinc-800 mb-12" />
          <div className="flex flex-col md:flex-row items-end md:items-start justify-between gap-10">
            <span className="hidden md:block font-serif text-9xl text-zinc-100 dark:text-zinc-900 leading-none select-none">Fin.</span>
            <div className="flex flex-col items-end text-right">
              <p className="text-lg md:text-xl font-serif text-zinc-900 dark:text-zinc-100 max-w-md mb-8">You have viewed all {prompts.length} prompts in <span className="italic">{topic}</span>.</p>
              <button onClick={() => containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })} className="group flex items-center gap-3 px-6 py-3 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold uppercase tracking-wider">
                Back to Top <RiArrowRightLine size={14} className="-rotate-90 group-hover:-translate-y-1 transition-transform" />
              </button>
            </div>
          </div>
        </div>
      </div>
      <style>{`.stroke-text { -webkit-text-stroke: 1px currentColor; color: transparent; }`}</style>
    </div>
  );
};

export default TopicDetail;
