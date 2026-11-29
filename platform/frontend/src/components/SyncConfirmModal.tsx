import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight, ExternalLink, Flag, X } from 'lucide-react';
import { IssueItem } from '../types';
import { formatDateDMY } from '../utils/formatDate';
import { ColumnDef, SortableFilterTable } from './SortableFilterTable';

export type SyncDirection = 'planner-to-jira' | 'jira-to-planner' | 'both';

interface PlannerTaskLite {
  id: string;
  title: string;
  start: string | null;
  due: string | null;
  percentComplete: number;
  assignees: string[];
}

interface SyncConfirmModalProps {
  open: boolean;
  issues: IssueItem[];
  plannerTasks: PlannerTaskLite[];
  onClose: () => void;
  onConfirm: (direction: SyncDirection, properties: string[]) => void;
}

const JIRA_BROWSE = 'https://aether-semiconductors.atlassian.net/browse/';

const PLANNER_PROPS = [
  { id: 'name', label: 'Task Name', mapsTo: 'Jira Issue Summary' },
  { id: 'start_date', label: 'Start Date', mapsTo: 'Jira Planner Start Date' },
  { id: 'due_date', label: 'Due Date', mapsTo: 'Jira Planner Due Date' },
  { id: 'comments', label: 'Comments & File Links', mapsTo: 'Jira Comments' },
  { id: 'assigned_to', label: 'Assigned Person', mapsTo: 'Jira AssignedTo' },
];

const JIRA_PROPS = [
  { id: 'name', label: 'Issue Name / Summary', mapsTo: 'Planner Task Name' },
  { id: 'start_date', label: 'Planner Start Date', mapsTo: 'Planner Start Date' },
  { id: 'due_date', label: 'Planner Due Date', mapsTo: 'Planner Due Date' },
  { id: 'comments', label: 'Jira Comments', mapsTo: 'Planner Task Chat' },
  { id: 'assigned_to', label: 'AssignedTo (Custom Field)', mapsTo: 'Planner Assignee' },
];

export const SyncConfirmModal: React.FC<SyncConfirmModalProps> = ({
  open,
  issues,
  plannerTasks,
  onClose,
  onConfirm,
}) => {
  const [direction, setDirection] = useState<SyncDirection>('planner-to-jira');
  const [plannerProps, setPlannerProps] = useState<Record<string, boolean>>({
    name: false,
    start_date: true,
    due_date: true,
    comments: true,
    assigned_to: false,
  });
  const [jiraProps, setJiraProps] = useState<Record<string, boolean>>({
    name: false,
    start_date: true,
    due_date: true,
    comments: true,
    assigned_to: false,
  });
  const [showAffectedPopup, setShowAffectedPopup] = useState(false);

  const plannerByTitle = useMemo(() => {
    const m: Record<string, PlannerTaskLite> = {};
    plannerTasks.forEach((pt) => {
      m[pt.title.trim().toLowerCase()] = pt;
    });
    return m;
  }, [plannerTasks]);

  // Dynamically compute affected issues strictly from checked properties & cached diffs
  const affectedIssues = useMemo(() => {
    const core = issues.filter((i) => i.issuetype !== 'Epic' && i.issuetype !== 'Sub-task');
    const activeProps = new Set<string>();
    Object.entries(plannerProps).forEach(([k, v]) => v && activeProps.add(k));
    Object.entries(jiraProps).forEach(([k, v]) => v && activeProps.add(k));
    if (activeProps.size === 0) return [];

    return core.filter((iss) => {
      const pt = plannerByTitle[iss.summary.trim().toLowerCase()];

      if (direction === 'planner-to-jira' || direction === 'both') {
        if (pt) {
          if (activeProps.has('start_date') && pt.start && pt.start !== iss.planner_start) return true;
          if (activeProps.has('due_date') && pt.due && pt.due !== iss.planner_due) return true;
          if (
            activeProps.has('assigned_to') &&
            pt.assignees.length > 0 &&
            !pt.assignees.includes(iss.owner_name)
          ) {
            return true;
          }
          if (activeProps.has('name') && pt.title.trim() !== iss.summary.trim()) return true;
        }
        if (activeProps.has('comments') && pt) {
          // Tasks present in Planner that may carry new comments/links
          return iss.comments_count === 0;
        }
      }

      if (direction === 'jira-to-planner' || direction === 'both') {
        if (!pt && iss.status !== 'Done') {
          if (
            activeProps.has('name') ||
            activeProps.has('start_date') ||
            activeProps.has('due_date') ||
            activeProps.has('assigned_to')
          ) {
            return true;
          }
        }
        if (pt) {
          if (activeProps.has('start_date') && iss.start_date && iss.start_date !== pt.start) return true;
          if (activeProps.has('due_date') && iss.due_date && iss.due_date !== pt.due) return true;
        }
      }

      return false;
    });
  }, [issues, plannerByTitle, plannerProps, jiraProps, direction]);

  if (!open) return null;

  const toggleProp = (side: 'planner' | 'jira', id: string) => {
    if (side === 'planner') {
      setPlannerProps((p) => ({ ...p, [id]: !p[id] }));
    } else {
      setJiraProps((p) => ({ ...p, [id]: !p[id] }));
    }
  };

  const selectedPropList = Array.from(
    new Set([
      ...Object.keys(plannerProps).filter((k) => plannerProps[k]),
      ...Object.keys(jiraProps).filter((k) => jiraProps[k]),
    ])
  );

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
    { key: 'summary', label: 'Issue Name', getValue: (r) => r.summary },
    {
      key: 'start_date',
      label: 'Start Date',
      getValue: (r) => formatDateDMY(r.start_date),
      sortValue: (r) => r.start_date || '9999-99-99',
    },
    {
      key: 'due_date',
      label: 'Due Date',
      getValue: (r) => formatDateDMY(r.due_date),
      sortValue: (r) => r.due_date || '9999-99-99',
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
              <h3 className="font-serif-display text-xl font-semibold">Synchronize Jira &amp; Teams Planner</h3>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-5 text-xs">
            {/* Direction Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[var(--ink-muted)]">Sync Direction:</span>
              <div className="flex items-center p-0.5 rounded-xl aether-subtle">
                {(
                  [
                    { id: 'planner-to-jira', label: 'Planner → Jira (Default)' },
                    { id: 'jira-to-planner', label: 'Jira → Planner' },
                    { id: 'both', label: 'Bidirectional' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDirection(d.id)}
                    className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                      direction === d.id ? 'bg-[var(--ink)] text-[var(--canvas)]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2-Column Property Mapping Checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl aether-subtle space-y-2.5">
                <h4 className="font-semibold text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Teams Planner Properties
                </h4>
                {PLANNER_PROPS.map((p) => (
                  <label key={`p-${p.id}`} className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={plannerProps[p.id]}
                      onChange={() => toggleProp('planner', p.id)}
                      className="rounded mt-0.5"
                    />
                    <div>
                      <span className="font-medium block">{p.label}</span>
                      <span className="text-[10px] text-[var(--ink-muted)]">↔ {p.mapsTo}</span>
                    </div>
                  </label>
                ))}
              </div>

              <div className="p-4 rounded-xl aether-subtle space-y-2.5">
                <h4 className="font-semibold text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Jira Cloud Properties
                </h4>
                {JIRA_PROPS.map((p) => (
                  <label key={`j-${p.id}`} className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={jiraProps[p.id]}
                      onChange={() => toggleProp('jira', p.id)}
                      className="rounded mt-0.5"
                    />
                    <div>
                      <span className="font-medium block">{p.label}</span>
                      <span className="text-[10px] text-[var(--ink-muted)]">↔ {p.mapsTo}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Dynamic Affected Issues Summary & Link */}
            <div className="p-4 rounded-xl aether-subtle flex items-center justify-between">
              <span>
                <strong>{affectedIssues.length}</strong> issue(s) differ on the selected properties and will be updated.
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
              disabled={selectedPropList.length === 0}
              onClick={() => {
                onConfirm(direction, selectedPropList);
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              Confirm &amp; Sync ({affectedIssues.length})
            </button>
          </div>
        </motion.div>
      </div>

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
                emptyMessage="No issues differ for the currently checked properties."
              />
            </div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};
