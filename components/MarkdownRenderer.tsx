import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getOptimizedImageUrl, handleImageError, isSafeHttpUrl } from '../utils/prompt';

const MarkdownRenderer: React.FC<{ content: string }> = ({ content }) => (
  <div className="prose prose-zinc dark:prose-invert prose-sm max-w-none animate-in fade-in duration-500">
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        img: ({ node: _node, src, alt, ...props }) => {
          const safeSrc = getOptimizedImageUrl(src, 1200);
          if (!safeSrc) return null;
          return (
            <div className="rounded-xl overflow-hidden border border-zinc-100 dark:border-zinc-800 my-4 shadow-sm">
              <img
                {...props}
                src={safeSrc}
                className="w-full h-auto m-0"
                alt={alt || 'content'}
                loading="lazy"
                decoding="async"
                onError={(e) => handleImageError(e, src)}
              />
            </div>
          );
        },
        a: ({ node: _node, href, ...props }) => (
          <a
            {...props}
            href={href && (href.startsWith('/') || href.startsWith('#') || isSafeHttpUrl(href)) ? href : undefined}
            className="text-zinc-900 dark:text-zinc-100 font-medium underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:decoration-zinc-500 dark:hover:decoration-zinc-400 transition-colors"
            target="_blank"
            rel="noopener noreferrer"
          />
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  </div>
);

export default MarkdownRenderer;
