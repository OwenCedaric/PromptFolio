import React from 'react';
import { RiArrowLeftSLine, RiArrowRightSLine } from '@remixicon/react';
import { getPaginationRange } from '../utils/prompt';

const Pagination: React.FC<{ currentPage: number; totalPages: number; onPageChange: (page: number) => void }> = ({
  currentPage,
  totalPages,
  onPageChange,
}) => {
  if (totalPages <= 1) return null;
  const navBtn = (target: number, disabled: boolean, label: string, Icon: typeof RiArrowLeftSLine) => (
    <button
      onClick={() => onPageChange(target)}
      disabled={disabled}
      aria-label={label}
      className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 disabled:opacity-30 disabled:cursor-not-allowed"
    >
      <Icon size={20} />
    </button>
  );

  return (
    <div className="flex flex-wrap justify-center items-center gap-1 md:gap-2 py-6 mt-auto select-none w-full shrink-0">
      {navBtn(Math.max(1, currentPage - 1), currentPage === 1, 'Previous Page', RiArrowLeftSLine)}
      {getPaginationRange(currentPage, totalPages).map((page, idx) =>
        page === '...' ? (
          <span key={`d-${idx}`} className="w-8 text-center text-xs text-zinc-400">...</span>
        ) : (
          <button
            key={`p-${page}`}
            onClick={() => onPageChange(page)}
            className={`w-8 h-8 flex items-center justify-center rounded-lg text-xs font-medium ${
              currentPage === page ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-sm' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {page}
          </button>
        )
      )}
      {navBtn(Math.min(totalPages, currentPage + 1), currentPage === totalPages, 'Next Page', RiArrowRightSLine)}
    </div>
  );
};

export default Pagination;
