import React from 'react';
import {
  RiAddLine, RiApps2Line, RiBookOpenLine, RiCloseLine, RiDownloadLine,
  RiLoginBoxLine, RiLogoutBoxRLine, RiMoonLine, RiSidebarFoldLine,
  RiSidebarUnfoldLine, RiStarLine, RiSunLine,
} from '@remixicon/react';
import { Category } from '../types';
import { Logo } from './Logo';

interface SidebarProps {
  siteName?: string;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  onCreateNew: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  isAuthenticated: boolean;
  onLogin: () => void;
  onLogout: () => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
  isCollapsed: boolean;
  toggleCollapse: () => void;
  onExport?: () => void;
  onLogoClick?: () => void;
  currentView: string;
  onNavigate: (view: string) => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  siteName, selectedCategory, onSelectCategory, onCreateNew, isOpen = false, onClose,
  isAuthenticated, onLogin, onLogout, isDarkMode, onToggleTheme, isCollapsed,
  toggleCollapse, onExport, onLogoClick, currentView, onNavigate,
}) => {
  const nav = [
    { label: 'All Prompts', active: currentView === 'library' && selectedCategory === 'All', Icon: RiApps2Line, run: () => { onNavigate('library'); onSelectCategory('All'); } },
    { label: 'Topics', active: currentView === 'topics' || currentView === 'topic-detail', Icon: RiBookOpenLine, run: () => onNavigate('topics') },
    { label: 'Favorites', active: currentView === 'library' && selectedCategory === 'Favorites', Icon: RiStarLine, run: () => { onNavigate('library'); onSelectCategory('Favorites'); } },
  ];

  const footerBtn = `flex items-center gap-3 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 p-2 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800/50 min-h-[44px] ${isCollapsed ? 'justify-center w-12 h-12' : 'w-full'}`;

  return (
    <aside className={`fixed md:relative z-50 flex flex-col h-full bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 transform transition-transform duration-300 ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} ${isCollapsed ? 'md:w-20' : 'md:w-64'} w-64 pb-[env(safe-area-inset-bottom)]`}>
      <div className={`h-20 flex items-center ${isCollapsed ? 'justify-center' : 'justify-start px-6'} shrink-0`}>
        <button
          onClick={isCollapsed ? toggleCollapse : onLogoClick}
          className="flex items-center gap-3 whitespace-nowrap hover:opacity-70 min-h-[44px]"
          title={isCollapsed ? 'Expand' : 'Reset to Home'}
          aria-label={isCollapsed ? 'Expand Sidebar' : 'Reset to Home'}
        >
          <Logo className="w-8 h-8 shrink-0 text-zinc-900 dark:text-zinc-100" />
          {!isCollapsed && <span className="text-lg font-bold tracking-tight text-zinc-900 dark:text-white">{siteName || 'PromptFolio'}</span>}
        </button>
        <button onClick={onClose} className="md:hidden ml-auto text-zinc-600 dark:text-zinc-400 p-2 min-w-[44px] min-h-[44px] flex items-center justify-center" aria-label="Close Sidebar">
          <RiCloseLine size={24} />
        </button>
      </div>

      {isAuthenticated && (
        <div className={`px-4 mb-6 ${isCollapsed ? 'flex justify-center' : ''}`}>
          <button onClick={onCreateNew} title="New Prompt" aria-label="Create New Prompt" className={`flex items-center justify-center gap-2 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 rounded-xl shadow-sm ${isCollapsed ? 'w-12 h-12' : 'w-full py-3 px-4 min-h-[44px]'}`}>
            <RiAddLine size={20} />
            {!isCollapsed && <span className="text-sm font-semibold">New Prompt</span>}
          </button>
        </div>
      )}

      <div className="flex-1 px-3 overflow-y-auto no-scrollbar">
        <nav className="space-y-1">
          {nav.map(({ label, active, Icon, run }) => (
            <button key={label} onClick={run} title={isCollapsed ? label : undefined} className={`w-full flex items-center ${isCollapsed ? 'justify-center' : 'gap-3 px-3'} py-3 text-sm rounded-lg min-h-[44px] ${active ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white font-medium' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'}`}>
              <Icon size={20} className={active ? 'text-zinc-900 dark:text-zinc-100' : 'opacity-70'} />
              {!isCollapsed && <span>{label}</span>}
            </button>
          ))}
        </nav>

        {!isCollapsed && (
          <div className="mt-8">
            <div className="mb-3 px-3 text-xs font-bold text-zinc-500 uppercase tracking-wider">Collections</div>
            <nav className="space-y-0.5">
              {Object.values(Category).map((cat) => {
                const active = currentView === 'library' && selectedCategory === cat;
                return (
                  <button key={cat} onClick={() => { onNavigate('library'); onSelectCategory(cat); }} className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg min-h-[44px] ${active ? 'bg-zinc-50 dark:bg-zinc-800/50 text-zinc-900 dark:text-white font-medium' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/30'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${active ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-300 dark:bg-zinc-700'}`} />
                    <span className="truncate">{cat}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      <div className={`p-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-col gap-1 ${isCollapsed ? 'items-center' : ''} shrink-0`}>
        <button onClick={toggleCollapse} className={`hidden md:flex ${footerBtn}`} aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}>
          {isCollapsed ? <RiSidebarUnfoldLine size={20} /> : <RiSidebarFoldLine size={20} />}
          {!isCollapsed && <span className="text-sm font-medium">Collapse</span>}
        </button>
        <button onClick={onToggleTheme} className={footerBtn} aria-label="Toggle Theme">
          {isDarkMode ? <RiSunLine size={20} /> : <RiMoonLine size={20} />}
          {!isCollapsed && <span className="text-sm font-medium">{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>}
        </button>
        {isAuthenticated && onExport && (
          <button onClick={onExport} className={footerBtn} aria-label="Export Data">
            <RiDownloadLine size={20} />
            {!isCollapsed && <span className="text-sm font-medium">Backup</span>}
          </button>
        )}
        <button onClick={isAuthenticated ? onLogout : onLogin} className={`${footerBtn} ${isAuthenticated ? 'hover:text-red-600 dark:hover:text-red-400' : ''}`} aria-label={isAuthenticated ? 'Sign out' : 'Admin Login'}>
          {isAuthenticated ? <RiLogoutBoxRLine size={20} /> : <RiLoginBoxLine size={20} />}
          {!isCollapsed && <span className="text-sm font-medium">{isAuthenticated ? 'Sign out' : 'Login'}</span>}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
