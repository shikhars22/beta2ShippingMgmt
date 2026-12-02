import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Filter, X } from 'lucide-react';
import { GateItem, IssueItem } from '../types';
import { formatDateDMY } from '../utils/formatDate';
import { IssueTable } from './IssueTable';

interface GateDetailModalProps {
  gate: GateItem | null;
  issues: IssueItem[];
  onClose: () => void;
  onFilterGantt: (gate: GateItem) => void;
}

const JIRA_BROWSE = 'https://aether-semiconductors.atlassian.net/browse/';

export const GateDetailModal: React.FC<GateDetailModalProps> = ({
  gate,
  issues,
  onClose,
  onFilterGantt,
}) => {
  useEffect(() => {
    if (!gate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [gate, onClose]);

  if (!gate) return null;

  const blockers = issues.filter((i) => gate.feeder_keys.includes(i.key));

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          onClick={(e) => e.stopPropagation()}
          className="aether-card w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        >
          <div className="prism-hairline" />

          <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[var(--border-hairline)]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {gate.gate_code && (
                  <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded bg-[var(--ink)] text-[var(--canvas)]">
                    Gate {gate.gate_code}
                  </span>
                )}
                <a
                  href={`${JIRA_BROWSE}${gate.key}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[var(--status-blue)] hover:underline"
                >
                  {gate.key}
                  <ExternalLink className="w-3 h-3" />
                </a>
                <span className="text-xs px-2 py-0.5 rounded aether-subtle">{gate.wave}</span>
                <span className="text-xs text-[var(--ink-muted)]">Target: {formatDateDMY(gate.target_date)}</span>
              </div>
              <h3 className="font-serif-display text-xl font-semibold mt-1">{gate.summary}</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Owner: <strong className="text-[var(--ink)]">{gate.owner}</strong> &bull; Progress:{' '}
                <strong className="text-[var(--ink)]">
                  {gate.progress_pct}% ({gate.done_feeders}/{gate.total_feeders} feeders)
                </strong>{' '}
                &bull; Gate Checks: <strong className="text-[var(--ink)]">{gate.checklist_done ?? 0}/{gate.checklist_total ?? 0}</strong>
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] shrink-0 cursor-pointer"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto flex-1">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-3">
              Tasks Feeding &amp; Blocking This Gate ({blockers.length})
            </h4>
            <IssueTable
              issues={blockers}
              emptyMessage="No feeding tasks linked to this gate yet."
            />
          </div>

          <div className="px-6 py-3.5 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs">
            <span className="text-[var(--ink-muted)]">
              Double-click headers to sort &bull; Click funnel to filter &bull;{' '}
              <kbd className="px-1.5 py-0.5 rounded aether-subtle font-mono">Esc</kbd> to close
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  onFilterGantt(gate);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg aether-subtle font-medium hover:opacity-80 cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5" />
                Filter Gantt to Gate
              </button>
              <button
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium hover:opacity-90 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
