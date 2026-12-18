import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiCloseLine, RiDownloadLine, RiErrorWarningLine, RiFileTextLine } from '@remixicon/react';

export type ExportScope = 'all' | 'author' | 'category' | 'topic' | 'tag';

const Shell: React.FC<{ isOpen: boolean; maxW?: string; children: React.ReactNode }> = ({ isOpen, maxW = 'max-w-sm', children }) =>
  isOpen
    ? createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className={`bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full ${maxW} overflow-hidden ring-1 ring-zinc-200 dark:ring-zinc-800`}>
            {children}
          </div>
        </div>,
        document.body
      )
    : null;

export const ConfirmModal: React.FC<{
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ isOpen, title, message, onConfirm, onCancel }) => (
  <Shell isOpen={isOpen}>
    <div className="p-6 flex flex-col items-center text-center">
      <div className="w-12 h-12 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mb-4">
        <RiErrorWarningLine size={24} />
      </div>
      <h3 className="text-lg font-semibold text-zinc-900 dark:text-white mb-2">{title}</h3>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed mb-6">{message}</p>
      <div className="flex gap-3 w-full">
        <button onClick={onCancel} className="flex-1 px-4 py-2.5 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg text-sm font-medium">Cancel</button>
        <button onClick={onConfirm} className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium">Delete</button>
      </div>
    </div>
  </Shell>
);

const SCOPES: ReadonlyArray<[ExportScope, string]> = [
  ['all', 'All Prompts'],
  ['category', 'By Category'],
  ['topic', 'By Topic'],
  ['tag', 'By Tag'],
  ['author', 'By Author'],
];

export const ExportModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onExport: (scope: ExportScope, value: string) => void;
  authors: string[];
  topics: string[];
  tags: string[];
  categories: string[];
}> = ({ isOpen, onClose, onExport, authors, topics, tags, categories }) => {
  const [scope, setScope] = useState<ExportScope>('all');
  const [selection, setSelection] = useState('');
  useEffect(() => setSelection(''), [scope]);
  const optionsMap: Record<Exclude<ExportScope, 'all'>, string[]> = { author: authors, category: categories, topic: topics, tag: tags };

  return (
    <Shell isOpen={isOpen} maxW="max-w-md flex flex-col max-h-[90vh]">
      <div className="p-5 border-b border-zinc-100 dark:border-zinc-800 flex justify-between items-center">
        <h3 className="text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2"><RiDownloadLine size={20} /> Export Backup</h3>
        <button onClick={onClose} aria-label="Close" className="text-zinc-400 hover:text-zinc-600 p-1 rounded-full"><RiCloseLine size={20} /></button>
      </div>
      <div className="p-6 overflow-y-auto space-y-5">
        <div className="grid grid-cols-2 gap-2">
          {SCOPES.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setScope(id)}
              className={`px-3 py-2.5 text-sm font-medium rounded-lg border ${scope === id ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100' : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'}`}
            >{label}</button>
          ))}
        </div>
        {scope !== 'all' && (
          <select value={selection} onChange={(e) => setSelection(e.target.value)} className="w-full px-3 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg text-sm outline-none text-zinc-900 dark:text-zinc-100">
            <option value="">Select {scope}...</option>
            {optionsMap[scope].map((opt) => <option key={opt} value={opt}>{opt}</option>)}
          </select>
        )}
        <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border border-zinc-100 dark:border-zinc-800 flex gap-3">
          <RiFileTextLine size={18} className="text-zinc-500 shrink-0 mt-0.5" />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Generates a Markdown (.md) backup containing Titles and latest Prompt content.</p>
        </div>
      </div>
      <div className="p-5 border-t border-zinc-100 dark:border-zinc-800 flex gap-3">
        <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800">Cancel</button>
        <button onClick={() => onExport(scope, selection)} disabled={scope !== 'all' && !selection} className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium bg-zinc-900 dark:bg-white text-white dark:text-black disabled:opacity-50 flex items-center justify-center gap-2">
          <RiDownloadLine size={16} /> Download
        </button>
      </div>
    </Shell>
  );
};

export const LoginModal: React.FC<{
  isOpen: boolean;
  password: string;
  error: boolean;
  onPasswordChange: (v: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}> = ({ isOpen, password, error, onPasswordChange, onSubmit, onClose }) => (
  <Shell isOpen={isOpen} maxW="max-w-xs">
    <form className="p-6" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <h2 className="text-xl font-bold text-zinc-900 dark:text-white mb-1">Admin Access</h2>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">Enter password to manage prompts.</p>
      <input type="password" autoFocus value={password} onChange={(e) => onPasswordChange(e.target.value)} placeholder="Password" className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none mb-2" />
      {error && <p className="text-xs text-red-500 mb-2">Incorrect password</p>}
      <div className="flex gap-2 mt-2">
        <button type="button" onClick={onClose} className="flex-1 py-2 text-sm font-medium text-zinc-500">Cancel</button>
        <button type="submit" className="flex-1 py-2 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg text-sm font-medium">Login</button>
      </div>
    </form>
  </Shell>
);
