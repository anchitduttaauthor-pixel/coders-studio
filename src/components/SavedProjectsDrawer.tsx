import React, { useEffect, useState } from 'react';
import { FilePlus2, Trash2, X } from 'lucide-react';
import type { Project } from '../types';
import {
  formatRelativeTime,
  getNonEmptyComponents,
  getProjectTitle,
} from '../utils/projectLogic';

interface SavedProjectsDrawerProps {
  isOpen: boolean;
  projects: Project[];
  activeProjectId: string;
  onClose: () => void;
  onSelectProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onNewProject: () => void;
}

export function SavedProjectsDrawer({
  isOpen,
  projects,
  activeProjectId,
  onClose,
  onSelectProject,
  onDeleteProject,
  onNewProject,
}: SavedProjectsDrawerProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteId(null);
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sortedProjects = [...projects].sort(
    (a, b) => b.updatedAt - a.updatedAt
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-projects-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#232A38] bg-[#10141D] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#1E2533] px-5 py-4">
          <div>
            <h2
              id="saved-projects-title"
              className="text-base font-semibold text-[#F4F7FC]"
            >
              Saved Projects
            </h2>
            <p className="mt-0.5 font-mono text-xs text-[#8B98AD] tabular-nums">
              {projects.length} {projects.length === 1 ? 'project' : 'projects'} stored locally
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Saved Projects"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#94A3B8] transition-colors hover:bg-[#1A2130] hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Project List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {sortedProjects.map((project) => {
            const title = getProjectTitle(project);
            const componentCount = getNonEmptyComponents(
              project.components
            ).length;
            const isActive = project.id === activeProjectId;
            const isConfirming = confirmDeleteId === project.id;

            const statusLabel =
              project.codeStatus === 'generated'
                ? 'Code ready'
                : project.codeStatus === 'blocked'
                  ? 'Safety blocked'
                  : 'Draft';

            const statusColor =
              project.codeStatus === 'generated'
                ? 'text-emerald-400'
                : project.codeStatus === 'blocked'
                  ? 'text-amber-400'
                  : 'text-[#8B98AD]';

            return (
              <div
                key={project.id}
                className={`rounded-2xl border transition-colors ${
                  isActive
                    ? 'border-amber-400/50 bg-[#171E2C]'
                    : 'border-[#232A38] bg-[#131720] hover:border-[#323E54]'
                }`}
              >
                <div className="flex items-start gap-2 p-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProject(project.id);
                      onClose();
                    }}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 rounded-lg"
                  >
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-[#F4F7FC]">
                        {title}
                      </span>
                      {isActive && (
                        <span className="shrink-0 font-mono text-[11px] font-medium text-amber-400">
                          Active
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8B98AD]">
                      <span className="font-mono tabular-nums">
                        {componentCount} {componentCount === 1 ? 'part' : 'parts'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={statusColor}>{statusLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatRelativeTime(project.updatedAt)}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeleteId(isConfirming ? null : project.id)
                    }
                    aria-label={`Delete project ${title}`}
                    className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl text-[#7E8CA3] transition-colors hover:bg-[#1E2636] hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/80"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {isConfirming && (
                  <div className="flex items-center justify-between gap-2 border-t border-[#232A38] bg-[#0D1119] px-3.5 py-2.5 rounded-b-2xl">
                    <span className="text-xs text-rose-200">
                      Delete this project permanently?
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] rounded-lg border border-[#2A3346] px-2.5 py-1 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-[#19202D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeleteProject(project.id);
                        }}
                        className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Drawer Footer */}
        <div className="border-t border-[#1E2533] p-4">
          <button
            type="button"
            onClick={() => {
              onNewProject();
              onClose();
            }}
            className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-[#0B0E14] transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>New Project</span>
          </button>
        </div>
      </div>
    </div>
  );
}
