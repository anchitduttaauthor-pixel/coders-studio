import React, { useEffect, useRef, useState } from 'react';
import { FilePlus2, FolderOpen, MoreVertical } from 'lucide-react';
import type { TabId } from '../types';

interface TopBarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onNewProject: () => void;
  onOpenSavedProjects: () => void;
  savedProjectCount: number;
  hasBlockedCode: boolean;
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'create', label: '1. Create' },
  { id: 'code', label: '2. Code' },
  { id: 'suggestions', label: '3. Suggestions' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onNewProject,
  onOpenSavedProjects,
  savedProjectCount,
  hasBlockedCode,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-[#1E2533] bg-[#0B0E14]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-2 px-2.5 sm:px-6">
        <nav
          role="tablist"
          aria-label="Workspace sections"
          className="flex h-full items-center gap-0.5 sm:gap-2 overflow-x-auto"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex h-full min-h-[44px] items-center whitespace-nowrap shrink-0 px-2.5 sm:px-4 text-[13px] sm:text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 focus-visible:ring-inset ${
                  isActive
                    ? 'text-[#F8FAFC]'
                    : 'text-[#8B98AD] hover:text-[#D1DAE8]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.id === 'code' && hasBlockedCode && (
                  <span className="sr-only"> (safety blocked)</span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-amber-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div ref={menuContainerRef} className="relative shrink-0">
          <button
            type="button"
            aria-label="Project menu"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#94A3B8] transition-colors duration-150 hover:bg-[#161C27] hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
          >
            <MoreVertical className="h-5 w-5" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Project actions"
              className="absolute right-0 mt-1.5 w-56 origin-top-right rounded-2xl border border-[#252E3F] bg-[#131720] p-1.5 shadow-2xl shadow-black/60"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNewProject();
                }}
                className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#E6ECF5] transition-colors duration-150 hover:bg-[#1C2332] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
              >
                <FilePlus2
                  className="h-4 w-4 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap">New Project</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSavedProjects();
                }}
                className="flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#E6ECF5] transition-colors duration-150 hover:bg-[#1C2332] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
              >
                <span className="flex items-center gap-3">
                  <FolderOpen
                    className="h-4 w-4 shrink-0 text-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap">Saved Projects</span>
                </span>
                <span className="font-mono text-xs text-[#8B98AD] tabular-nums">
                  {savedProjectCount}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
