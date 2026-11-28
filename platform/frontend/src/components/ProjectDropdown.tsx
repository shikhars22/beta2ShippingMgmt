import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, FolderKanban } from 'lucide-react';
import { ProjectSummary } from '../types';

interface ProjectDropdownProps {
  projects: ProjectSummary[];
  activeProjectId: string;
  onSelect: (projectId: string) => void;
}

export const ProjectDropdown: React.FC<ProjectDropdownProps> = ({
  projects,
  activeProjectId,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const active = projects.find((p) => p.id === activeProjectId) || projects[0];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl aether-subtle hover:opacity-90 transition cursor-pointer text-left min-w-[200px] justify-between"
      >
        <div className="flex items-center gap-2 min-w-0">
          <FolderKanban className="w-3.5 h-3.5 text-[var(--status-blue)] shrink-0" />
          <span className="text-xs font-semibold truncate">
            {active ? active.name : 'Select Project'}
          </span>
          {active && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-[var(--surface)] border border-[var(--border-hairline)]">
              {active.code}
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--ink-muted)] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 mt-2 w-72 aether-card rounded-2xl shadow-2xl overflow-hidden z-50"
          >
            <div className="px-3.5 py-2 border-b border-[var(--border-hairline)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Jira &amp; Planner Workspaces
            </div>
            <div className="p-1.5 space-y-1 max-h-64 overflow-y-auto">
              {projects.map((p) => {
                const isSelected = p.id === activeProjectId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelect(p.id);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--surface-subtle)] font-semibold'
                        : 'hover:bg-[var(--surface-subtle)]/60'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs truncate">{p.name}</span>
                        <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold rounded bg-[var(--surface)] border border-[var(--border-hairline)]">
                          {p.code}
                        </span>
                      </div>
                      <p className="text-[10px] text-[var(--ink-muted)] truncate mt-0.5">
                        {p.synced_at
                          ? `Cached: ${new Date(p.synced_at).toLocaleDateString()}`
                          : 'Ready to sync'}
                      </p>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[var(--status-green)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
