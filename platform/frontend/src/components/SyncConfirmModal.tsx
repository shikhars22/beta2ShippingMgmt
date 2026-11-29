import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight, ExternalLink, Flag, X } from 'lucide-react';
import { IssueItem } from '../types';
import { formatDateDMY } from '../utils/formatDate';
import { ColumnDef, SortableFilterTable } from './SortableFilterTable';

interface SyncConfirmModalProps {
  direction: 'jira-to-planner' | 'planner-to-jira' | null;
  issues: IssueItem[];
  onClose: () => void;
  onConfirm: (direction: 'jira-to-planner' | 'planner-to-jira') => void;
}

const JIRA_BROWSE = 'https://aether-semiconductors.atlassian.net/browse/';
const PROPS = [
  { id: 'name', label: 'Task Name / Summary' },
  { id: 'start_date', label: 'Start Date' },
  { id: 'due_date', label: 'Due Date' },
  { id: 'comments', label: 'Comments & File Links' },
  { id: 'assigned_to', label: 'Assigned To (Owner)' },
];

export const SyncConfirmModal: React.FC<SyncConfirmModalProps> = ({
  direction,
  issues,
  onClose,
  onConfirm,
}) => {
  const [plannerProps, setPlannerProps] = useState<Record<string, boolean>>({
    name: true,
    start_date: true,
    due_date: true,
    comments: true,
    assigned_to: true,
  });
  const [jiraProps, setJiraProps] = useState<Record<string, boolean>>({
    name: true,
    start_date: true,
    due_date: true,
    comments: true,
    assigned_to: true,
  });
  const [showAffectedPopup, setShowAffectedPopup] = useState(false);

  const affectedIssues = useMemo(() => {
    const core = issues.filter((i) => i.issuetype !== 'Epic' && i.issuetype !== 'Sub-task');
    const anyChecked =
      Object.values(plannerProps).some(Boolean) || Object.values(jiraProps).some(Boolean);
    if (!anyChecked) return [];
    if (direction === 'jira-to-planner') {
      return core.filter((i) => i.status !== 'Done');
    }
    return core.filter((i) => Boolean(i.planner_start || i.planner_due || i.comments_count > 0));
  }, [issues, plannerProps, jiraProps, direction]);

  if (!direction) return null;

  const toggleProp = (side: 'planner' | 'jira', id: string) => {
    if (side === 'planner') {
      setPlannerProps((p) => ({ ...p, [id]: !p[id] }));
    } else {
      setJiraProps((p) => ({ ...p, [id]: !p[id] }));
    }
  };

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
          className="inline-flex items-center gap-1 font-mono font-bold text-[var(--status-blue)] hover:underline"
        >
          {r.key}
          <ExternalLink className="w-2.5 h-2.5" />
        </a>
      ),
    },
    { key: 'summary', label: 'Issue Name', getValue: (r) => r.summary },
    {
      key: 'start_date',
      label: 'Start Date',
      getValue: (r) => formatDateDMY(r.start_date),
    },
    {
      key: 'due_date',
      label: 'Due Date',
      getValue: (r) => formatDateDMY(r.due_date),
    },
    { key: 'owner_name', label: 'Assigned To', getValue: (r) => r.owner_name },
    { key: 'priority', label: 'Priority', getValue: (r) => r.priority || 'Medium' },
    {
      key: 'flagged',
      label: 'Flag',
      align: 'center',
      getValue: (r) => (r.flagged ? 'Flagged' : 'No'),
      render: (r) =>
        r.flagged ? (
          <Flag className="w-3.5 h-3.5 text-[var(--status-red)] fill-[var(--status-red)] inline" />
        ) : (
          <span className="text-[var(--ink-muted)] opacity-40">—</span>
        ),
    },
  ];

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          onClick={(e) => e.stopPropagation()}
          className="aether-card w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        >
          <div className="prism-hairline" />
          <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[var(--status-blue)]" />
              <h3 className="font-serif-display text-xl font-semibold">
                Confirm Sync: {direction === 'jira-to-planner' ? 'Jira → Teams Planner' : 'Teams Planner → Jira'}
              </h3>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-5 text-xs">
            <p className="text-[var(--ink-muted)]">
              Select the properties included in this synchronization run before executing live updates:
            </p>

            {/* 2-Column Property Checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl aether-subtle space-y-2.5">
                <h4 className="font-semibold text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Teams Planner Properties
                </h4>
                {PROPS.map((p) => (
                  <label key={`p-${p.id}`} className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={plannerProps[p.id]}
                      onChange={() => toggleProp('planner', p.id)}
                      className="rounded"
                    />
                    <span className="font-medium">{p.label}</span>
                  </label>
                ))}
              </div>

              <div className="p-4 rounded-xl aether-subtle space-y-2.5">
                <h4 className="font-semibold text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Jira Cloud Properties
                </h4>
                {PROPS.map((p) => (
                  <label key={`j-${p.id}`} className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={jiraProps[p.id]}
                      onChange={() => toggleProp('jira', p.id)}
                      className="rounded"
                    />
                    <span className="font-medium">{p.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Affected Issues Summary & Link */}
            <div className="p-4 rounded-xl aether-subtle flex items-center justify-between">
              <span>
                <strong>{affectedIssues.length}</strong> issues will be evaluated/affected by this sync.
              </span>
              <button
                type="button"
                onClick={() => setShowAffectedPopup(true)}
                className="font-semibold text-[var(--status-blue)] hover:underline cursor-pointer"
              >
                View {affectedIssues.length} affected issues →
              </button>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-[var(--border-hairline)] flex items-center justify-end gap-2 text-xs">
            <button onClick={onClose} className="px-4 py-2 rounded-lg aether-subtle font-medium cursor-pointer">
              Cancel
            </button>
            <button
              onClick={() => {
                onConfirm(direction);
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium hover:opacity-90 cursor-pointer"
            >
              Confirm &amp; Sync
            </button>
          </div>
        </motion.div>
      </div>

      {/* Affected Issues Table Pop-Up */}
      {showAffectedPopup && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setShowAffectedPopup(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="aether-card w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
          >
            <div className="prism-hairline" />
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
              <h3 className="font-serif-display text-xl font-semibold">
                Affected Issues Preview ({affectedIssues.length})
              </h3>
              <button
                onClick={() => setShowAffectedPopup(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <SortableFilterTable
                rows={affectedIssues}
                columns={columns}
                rowKey={(r) => r.key}
              />
            </div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};
