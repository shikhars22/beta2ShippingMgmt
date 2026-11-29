import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Flag, Layers, X } from 'lucide-react';
import { GateItem, IssueItem } from '../types';
import { formatDateDMY } from '../utils/formatDate';
import { ColumnDef, SortableFilterTable } from './SortableFilterTable';

interface GateDetailModalProps {
  gate: GateItem | null;
  issues: IssueItem[];
  onClose: () => void;
  onFilterGantt?: (gate: GateItem) => void;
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

  const columns: ColumnDef<IssueItem>[] = [
    {
      key: 'key',
      label: 'Key',
      getValue: (r) => r.key,
      render: (r) => (
        <a
          href={`${JIRA_BROWSE}${r.key}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-mono font-bold text-[var(--status-blue)] hover:underline whitespace-nowrap"
        >
          {r.key}
          <ExternalLink className="w-2.5 h-2.5" />
        </a>
      ),
    },
    {
      key: 'summary',
      label: 'Task Name',
      getValue: (r) => r.summary,
      render: (r) => <span className="font-medium block max-w-[260px]">{r.summary}</span>,
    },
    {
      key: 'start_date',
      label: 'Start Date',
      getValue: (r) => formatDateDMY(r.start_date),
      sortValue: (r) => r.start_date || '9999-99-99',
      render: (r) => (
        <span className="font-mono text-[11px] text-[var(--ink-muted)] whitespace-nowrap">
          {formatDateDMY(r.start_date)}
        </span>
      ),
    },
    {
      key: 'due_date',
      label: 'Due Date',
      getValue: (r) => formatDateDMY(r.due_date),
      sortValue: (r) => r.due_date || '9999-99-99',
      render: (r) => (
        <span className="font-mono text-[11px] text-[var(--ink-muted)] whitespace-nowrap">
          {formatDateDMY(r.due_date)}
        </span>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      getValue: (r) => r.priority || 'Medium',
      render: (r) => (
        <span className="px-2 py-0.5 rounded text-[10px] font-medium aether-subtle whitespace-nowrap">
          {r.priority || 'Medium'}
        </span>
      ),
    },
    {
      key: 'flagged',
      label: 'Flag',
      align: 'center',
      getValue: (r) => (r.flagged ? 'Flagged' : 'No'),
      render: (r) =>
        r.flagged ? (
          <Flag className="w-3.5 h-3.5 text-[var(--status-red)] fill-[var(--status-red)] inline" />
        ) : (
          <span className="text-[var(--ink-muted)] opacity-35">—</span>
        ),
    },
    {
      key: 'owner_name',
      label: 'Owner',
      getValue: (r) => r.owner_name,
      render: (r) => <span className="whitespace-nowrap">{r.owner_name}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      getValue: (r) => r.status,
      render: (r) => (
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
            r.status === 'Done'
              ? 'bg-[var(--status-blue-bg)] text-[var(--status-blue)]'
              : r.rgb === 'red'
              ? 'bg-[var(--status-red-bg)] text-[var(--status-red)]'
              : 'bg-[var(--status-green-bg)] text-[var(--status-green)]'
          }`}
        >
          {r.status}
        </span>
      ),
    },
  ];

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/65 backdrop-blur-xs"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          onClick={(e) => e.stopPropagation()}
          className="aether-card w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        >
          <div className="prism-hairline" />

          <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[var(--border-hairline)]">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Layers className="w-4 h-4 text-[var(--status-blue)]" />
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-[var(--ink)] text-[var(--canvas)]">
                  Gate {gate.gate_code || gate.key}
                </span>
                <a
                  href={`${JIRA_BROWSE}${gate.key}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[var(--status-blue)] hover:underline"
                >
                  {gate.key}
                  <ExternalLink className="w-3 h-3" />
                </a>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full aether-subtle">
                  {gate.wave}
                </span>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full aether-subtle">
                  {gate.status}
                </span>
                <span className="text-xs font-mono font-bold">
                  {gate.progress_pct}% ({gate.done_feeders}/{gate.total_feeders} Done)
                </span>
              </div>
              <h3 className="font-serif-display text-xl font-semibold mt-1.5">{gate.summary}</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Target Date: <strong>{formatDateDMY(gate.target_date)}</strong> &bull; Gate Owner:{' '}
                <strong>{gate.owner}</strong> &bull; Checklists: {gate.checklist_done ?? 0}/
                {gate.checklist_total ?? 0}
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto flex-1">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-3">
              Tasks Feeding &amp; Blocking This Gate ({blockers.length})
            </h4>
            <SortableFilterTable
              rows={blockers}
              columns={columns}
              rowKey={(r) => r.key}
              defaultSortKey="start_date"
              defaultSortDir="asc"
              emptyMessage="No feeding tasks linked to this gate yet."
            />
          </div>

          <div className="px-6 py-3.5 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs">
            <span className="text-[var(--ink-muted)]">
              Double-click headers to sort &bull; Click funnel to filter &bull;{' '}
              <kbd className="px-1.5 py-0.5 rounded aether-subtle font-mono">Esc</kbd> to close
            </span>
            <div className="flex items-center gap-2">
              {onFilterGantt && (
                <button
                  onClick={() => {
                    onFilterGantt(gate);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 rounded-lg aether-subtle font-medium hover:opacity-80 cursor-pointer"
                >
                  Filter Gantt to Gate {gate.gate_code || gate.key}
                </button>
              )}
              <button
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
