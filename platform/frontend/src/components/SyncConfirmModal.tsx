import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  messages?: string[];
  references?: Array<{ url: string; alias: string }>;
}

const normalizeCommentText = (s: string): string => s.replace(/\s+/g, ' ').trim().toLowerCase();

const extractUrlsFromText = (s: string): string[] => s.match(/https?:\/\/[^\s)\]]+/g) || [];

const isTextContainedInList = (needle: string, haystack: string[]): boolean => {
  const norm = normalizeCommentText(needle);
  if (!norm) return true;
  const urls = extractUrlsFromText(needle);
  if (urls.length > 0 && urls.some((u) => haystack.some((h) => h.includes(u)))) {
    return true;
  }
  const snippet = norm.length > 35 ? norm.slice(0, 35) : norm;
  return haystack.some((h) => {
    const nh = normalizeCommentText(h);
    return nh.includes(norm) || nh.includes(snippet);
  });
};

interface SyncChangeItem {
  target: 'Jira' | 'Teams Planner';
  field: string;
  oldVal?: string;
  newVal: string;
  isAddition?: boolean;
}

interface AffectedIssueRow extends IssueItem {
  changes: SyncChangeItem[];
  targetSystems: string;
}

interface SyncConfirmModalProps {
  open: boolean;
  refreshing?: boolean;
  issues: IssueItem[];
  plannerTasks: PlannerTaskLite[];
  onClose: () => void;
  onConfirm: (direction: SyncDirection, properties: string[], plannerDateTarget?: 'jira' | 'planner') => void;
}

const JIRA_BROWSE = 'https://aether-semiconductors.atlassian.net/browse/';

const PLANNER_PROPS = [
  { id: 'name', label: 'Task Name', mapsTo: 'Jira Issue Summary' },
  { id: 'start_date', label: 'Start Date', mapsTo: 'Jira Start or Planner Start' },
  { id: 'due_date', label: 'Due Date', mapsTo: 'Jira Due or Planner Due' },
  { id: 'comments', label: 'Comments & File Links', mapsTo: 'Jira Comments' },
  { id: 'assigned_to', label: 'Assigned Person', mapsTo: 'Jira AssignedTo' },
];

const JIRA_PROPS = [
  { id: 'name', label: 'Issue Name / Summary', mapsTo: 'Planner Task Name' },
  { id: 'start_date', label: 'Jira Start Date', mapsTo: 'Planner Start Date' },
  { id: 'due_date', label: 'Jira Due Date', mapsTo: 'Planner Due Date' },
  { id: 'planner_start_date', label: 'Planner Start Date (Jira Custom)', mapsTo: 'Planner Start Date' },
  { id: 'planner_due_date', label: 'Planner Due Date (Jira Custom)', mapsTo: 'Planner Due Date' },
  { id: 'comments', label: 'Jira Comments', mapsTo: 'Planner Task Chat' },
  { id: 'assigned_to', label: 'AssignedTo (Custom Field)', mapsTo: 'Planner Assignee' },
];

const TriStateCheckbox: React.FC<{
  checkedCount: number;
  totalCount: number;
  disabled: boolean;
  label: string;
  onToggleAll: () => void;
}> = ({ checkedCount, totalCount, disabled, label, onToggleAll }) => {
  const ref = useRef<HTMLInputElement>(null);
  const allChecked = checkedCount === totalCount && totalCount > 0;
  const someChecked = checkedCount > 0 && checkedCount < totalCount;

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = someChecked;
    }
  }, [someChecked]);

  return (
    <label
      className={`flex items-center gap-2 font-semibold text-[11px] uppercase tracking-wider ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <input
        ref={ref}
        type="checkbox"
        disabled={disabled}
        checked={allChecked}
        onChange={onToggleAll}
        className="rounded accent-[var(--status-blue)]"
      />
      <span>{label}</span>
    </label>
  );
};

export const SyncConfirmModal: React.FC<SyncConfirmModalProps> = ({
  open,
  refreshing = false,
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
    planner_start_date: false,
    planner_due_date: false,
    comments: true,
    assigned_to: false,
  });
  const [plannerDateTarget, setPlannerDateTarget] = useState<'jira' | 'planner'>('planner');
  const [showAffectedPopup, setShowAffectedPopup] = useState(false);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (showAffectedPopup) {
          setShowAffectedPopup(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, showAffectedPopup, onClose]);

  const plannerDisabled = direction === 'jira-to-planner';
  const jiraDisabled = direction === 'planner-to-jira';

  const { plannerById, plannerByTitle } = useMemo(() => {
    const byId: Record<string, PlannerTaskLite> = {};
    const byTitle: Record<string, PlannerTaskLite> = {};
    plannerTasks.forEach((pt) => {
      if (pt.id) byId[pt.id] = pt;
      byTitle[pt.title.trim().toLowerCase()] = pt;
    });
    return { plannerById: byId, plannerByTitle: byTitle };
  }, [plannerTasks]);

  const activePropsSet = useMemo(() => {
    const s = new Set<string>();
    if (!plannerDisabled) {
      Object.entries(plannerProps).forEach(([k, v]) => v && s.add(k));
    }
    if (!jiraDisabled) {
      Object.entries(jiraProps).forEach(([k, v]) => v && s.add(k));
    }
    return s;
  }, [plannerProps, jiraProps, plannerDisabled, jiraDisabled]);

  // Compute exact field-level Old (Red) -> New (Green) changes per affected issue
  const affectedRows = useMemo<AffectedIssueRow[]>(() => {
    if (activePropsSet.size === 0) return [];
    const core = issues.filter((i) => i.issuetype !== 'Epic' && i.issuetype !== 'Sub-task');
    const out: AffectedIssueRow[] = [];

    for (const iss of core) {
      const pt =
        (iss.planner_task_id ? plannerById[iss.planner_task_id] : undefined) ||
        plannerByTitle[iss.summary.trim().toLowerCase()];
      const changes: SyncChangeItem[] = [];

      if (direction === 'planner-to-jira' || direction === 'both') {
        if (pt) {
          const targetStart = plannerDateTarget === 'jira' ? iss.start_date : iss.planner_start;
          const targetDue = plannerDateTarget === 'jira' ? iss.due_date : iss.planner_due;
          const startLabel = plannerDateTarget === 'jira' ? 'Jira Start Date' : 'Planner Start Date';
          const dueLabel = plannerDateTarget === 'jira' ? 'Jira Due Date' : 'Planner Due Date';

          if (activePropsSet.has('start_date') && pt.start && pt.start !== targetStart) {
            changes.push({
              target: 'Jira',
              field: startLabel,
              oldVal: formatDateDMY(targetStart),
              newVal: formatDateDMY(pt.start),
            });
          }
          if (activePropsSet.has('due_date') && pt.due && pt.due !== targetDue) {
            changes.push({
              target: 'Jira',
              field: dueLabel,
              oldVal: formatDateDMY(targetDue),
              newVal: formatDateDMY(pt.due),
            });
          }
          if (
            activePropsSet.has('assigned_to') &&
            pt.assignees.length > 0 &&
            !pt.assignees.includes(iss.owner_name)
          ) {
            changes.push({
              target: 'Jira',
              field: 'AssignedTo',
              oldVal: iss.owner_name || 'Unassigned',
              newVal: pt.assignees.join(', '),
            });
          }
          if (activePropsSet.has('name') && pt.title.trim() !== iss.summary.trim()) {
            changes.push({
              target: 'Jira',
              field: 'Issue Summary',
              oldVal: iss.summary,
              newVal: pt.title,
            });
          }
          if (activePropsSet.has('comments')) {
            const jiraComments = iss.comments || [];
            const pMsgs = pt.messages || [];
            const pRefs = pt.references || [];
            const unsyncedMsgs = pMsgs.filter((pm) => !isTextContainedInList(pm, jiraComments)).length;
            const unsyncedRefs = pRefs.filter((pr) => !jiraComments.some((jc) => jc.includes(pr.url))).length;
            const totalNew = unsyncedMsgs + unsyncedRefs;
            if (totalNew > 0) {
              changes.push({
                target: 'Jira',
                field: 'Comments & Links',
                newVal: `+ Append ${totalNew} new Planner comment(s)/link(s) to Jira`,
                isAddition: true,
              });
            }
          }
        }
      }

      if (direction === 'jira-to-planner' || direction === 'both') {
        if (!pt && iss.status !== 'Done' && !iss.is_planner_checklist) {
          if (
            activePropsSet.has('name') ||
            activePropsSet.has('start_date') ||
            activePropsSet.has('due_date') ||
            activePropsSet.has('assigned_to')
          ) {
            changes.push({
              target: 'Teams Planner',
              field: 'New Task',
              oldVal: 'Not in Planner',
              newVal: `Create (${iss.owner_name})`,
            });
          }
        } else if (pt) {
          const jStartSrc =
            activePropsSet.has('planner_start_date') && !activePropsSet.has('start_date')
              ? iss.planner_start
              : iss.start_date;
          const jDueSrc =
            activePropsSet.has('planner_due_date') && !activePropsSet.has('due_date')
              ? iss.planner_due
              : iss.due_date;

          if (
            (activePropsSet.has('start_date') || activePropsSet.has('planner_start_date')) &&
            jStartSrc &&
            jStartSrc !== pt.start
          ) {
            changes.push({
              target: 'Teams Planner',
              field: 'Start Date',
              oldVal: formatDateDMY(pt.start),
              newVal: formatDateDMY(jStartSrc),
            });
          }
          if (
            (activePropsSet.has('due_date') || activePropsSet.has('planner_due_date')) &&
            jDueSrc &&
            jDueSrc !== pt.due
          ) {
            changes.push({
              target: 'Teams Planner',
              field: 'Due Date',
              oldVal: formatDateDMY(pt.due),
              newVal: formatDateDMY(jDueSrc),
            });
          }
          if (activePropsSet.has('assigned_to') && iss.owner_name && !pt.assignees.includes(iss.owner_name)) {
            changes.push({
              target: 'Teams Planner',
              field: 'Assignee',
              oldVal: pt.assignees.join(', ') || 'Unassigned',
              newVal: iss.owner_name,
            });
          }
          if (activePropsSet.has('comments')) {
            const jiraComments = iss.comments || [];
            const pMsgs = pt.messages || [];
            const pRefUrls = (pt.references || []).map((r) => r.url);
            const pHaystack = [...pMsgs, ...pRefUrls];
            const unsyncedJira = jiraComments.filter((jc) => {
              const normJ = normalizeCommentText(jc);
              if (!normJ) return false;
              if (
                normJ.includes('synced from teams planner task') ||
                normJ.includes('deliverable attached in teams planner task')
              ) {
                return false;
              }
              return !isTextContainedInList(jc, pHaystack);
            }).length;
            if (unsyncedJira > 0) {
              changes.push({
                target: 'Teams Planner',
                field: 'Comments & Links',
                newVal: `+ Append ${unsyncedJira} new Jira comment(s) to Planner (with Jira metadata)`,
                isAddition: true,
              });
            }
          }
        }
      }

      if (changes.length > 0) {
        const systems = Array.from(new Set(changes.map((c) => c.target))).join(' & ');
        out.push({ ...iss, changes, targetSystems: systems });
      }
    }
    return out;
  }, [issues, plannerById, plannerByTitle, activePropsSet, direction, plannerDateTarget]);

  if (!open) return null;

  const toggleProp = (side: 'planner' | 'jira', id: string) => {
    if (side === 'planner' && !plannerDisabled) {
      setPlannerProps((p) => ({ ...p, [id]: !p[id] }));
    } else if (side === 'jira' && !jiraDisabled) {
      setJiraProps((p) => ({ ...p, [id]: !p[id] }));
    }
  };

  const toggleAll = (side: 'planner' | 'jira') => {
    if (side === 'planner' && !plannerDisabled) {
      const allOn = Object.values(plannerProps).every(Boolean);
      const next: Record<string, boolean> = {};
      PLANNER_PROPS.forEach((p) => (next[p.id] = !allOn));
      setPlannerProps(next);
    } else if (side === 'jira' && !jiraDisabled) {
      const allOn = Object.values(jiraProps).every(Boolean);
      const next: Record<string, boolean> = {};
      JIRA_PROPS.forEach((p) => (next[p.id] = !allOn));
      setJiraProps(next);
    }
  };

  const plannerCheckedCount = Object.values(plannerProps).filter(Boolean).length;
  const jiraCheckedCount = Object.values(jiraProps).filter(Boolean).length;

  const columns: ColumnDef<AffectedIssueRow>[] = [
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
      label: 'Issue Name',
      getValue: (r) => r.summary,
      render: (r) => <span className="font-medium block max-w-[210px]">{r.summary}</span>,
    },
    {
      key: 'targetSystems',
      label: 'Where',
      getValue: (r) => r.targetSystems,
      render: (r) => (
        <span className="px-2 py-0.5 rounded text-[10px] font-semibold aether-subtle whitespace-nowrap">
          {r.targetSystems}
        </span>
      ),
    },
    {
      key: 'changes',
      label: 'Changes / Additions',
      getValue: (r) =>
        r.changes.map((c) => (c.isAddition ? `${c.field}: ${c.newVal}` : `${c.field}: ${c.oldVal} -> ${c.newVal}`)).join('; '),
      render: (r) => (
        <div className="space-y-1 min-w-[230px]">
          {r.changes.map((c, idx) => (
            <div key={idx} className="text-[11px] leading-snug">
              <span className="text-[var(--ink-muted)] font-medium">{c.field}: </span>
              {c.isAddition ? (
                <span className="text-[var(--status-green)] font-semibold">{c.newVal}</span>
              ) : (
                <>
                  <span className="text-[var(--status-red)] line-through font-mono">{c.oldVal}</span>
                  <span className="mx-1 text-[var(--ink-muted)]">→</span>
                  <span className="text-[var(--status-green)] font-semibold font-mono">{c.newVal}</span>
                </>
              )}
            </div>
          ))}
        </div>
      ),
    },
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[var(--ink-muted)]">Sync Direction:</span>
              <div className="flex items-center p-0.5 rounded-xl aether-subtle">
                {(
                  [
                    { id: 'planner-to-jira', label: 'Planner → Jira (Default)', disabled: false },
                    { id: 'jira-to-planner', label: 'Jira → Planner', disabled: false },
                    { id: 'both', label: 'Bidirectional (Soon)', disabled: true },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    disabled={d.disabled}
                    title={d.disabled ? 'Bidirectional conflict resolution coming soon' : undefined}
                    onClick={() => !d.disabled && setDirection(d.id)}
                    className={`px-3 py-1 rounded-lg font-medium transition ${
                      d.disabled
                        ? 'opacity-40 cursor-not-allowed text-[var(--ink-muted)]'
                        : direction === d.id
                        ? 'bg-[var(--ink)] text-[var(--canvas)] cursor-pointer'
                        : 'text-[var(--ink-muted)] cursor-pointer'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2-Column Property Mapping Checkboxes with Tri-State Select All */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                className={`p-4 rounded-xl aether-subtle space-y-2.5 transition ${
                  plannerDisabled ? 'opacity-45' : ''
                }`}
              >
                <div className="pb-2 border-b border-[var(--border-hairline)]">
                  <TriStateCheckbox
                    checkedCount={plannerCheckedCount}
                    totalCount={PLANNER_PROPS.length}
                    disabled={plannerDisabled}
                    label="Teams Planner Properties"
                    onToggleAll={() => toggleAll('planner')}
                  />
                </div>
                {PLANNER_PROPS.map((p) => {
                  const isDate = p.id === 'start_date' || p.id === 'due_date';
                  const subLabel =
                    p.id === 'start_date'
                      ? plannerDateTarget === 'jira'
                        ? 'Jira Start Date'
                        : 'Jira Planner Start Date'
                      : p.id === 'due_date'
                      ? plannerDateTarget === 'jira'
                        ? 'Jira Due Date'
                        : 'Jira Planner Due Date'
                      : p.mapsTo;
                  return (
                    <div key={`p-${p.id}`} className="flex items-start justify-between gap-2">
                      <label
                        className={`flex items-start gap-2.5 ${
                          plannerDisabled ? 'cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={plannerDisabled}
                          checked={plannerProps[p.id]}
                          onChange={() => toggleProp('planner', p.id)}
                          className="rounded mt-0.5"
                        />
                        <div>
                          <span className="font-medium block">{p.label}</span>
                          <span className="text-[10px] text-[var(--ink-muted)]">↔ {subLabel}</span>
                        </div>
                      </label>
                      {isDate && (
                        <div className="inline-flex rounded-md border border-[var(--border-hairline)] overflow-hidden text-[10px] shrink-0">
                          {(['jira', 'planner'] as const).map((tgt) => (
                            <button
                              key={tgt}
                              type="button"
                              disabled={plannerDisabled}
                              onClick={() => setPlannerDateTarget(tgt)}
                              className={`px-1.5 py-0.5 capitalize cursor-pointer ${
                                plannerDateTarget === tgt
                                  ? 'bg-[var(--ink)] text-[var(--canvas)] font-semibold'
                                  : 'text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]'
                              }`}
                            >
                              {tgt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div
                className={`p-4 rounded-xl aether-subtle space-y-2.5 transition ${
                  jiraDisabled ? 'opacity-45' : ''
                }`}
              >
                <div className="pb-2 border-b border-[var(--border-hairline)]">
                  <TriStateCheckbox
                    checkedCount={jiraCheckedCount}
                    totalCount={JIRA_PROPS.length}
                    disabled={jiraDisabled}
                    label="Jira Cloud Properties"
                    onToggleAll={() => toggleAll('jira')}
                  />
                </div>
                {JIRA_PROPS.map((p) => (
                  <label
                    key={`j-${p.id}`}
                    className={`flex items-start gap-2.5 ${
                      jiraDisabled ? 'cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={jiraDisabled}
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

            <div className="p-4 rounded-xl aether-subtle flex items-center justify-between">
              {refreshing ? (
                <span className="text-[var(--status-blue)] font-medium">
                  Refreshing latest Jira &amp; Teams Planner data into cache...
                </span>
              ) : (
                <span>
                  <strong>{affectedRows.length}</strong> issue(s) differ on the selected properties and will be updated.
                </span>
              )}
              <button
                type="button"
                disabled={refreshing}
                onClick={() => setShowAffectedPopup(true)}
                className="font-semibold text-[var(--status-blue)] hover:underline disabled:opacity-40 cursor-pointer"
              >
                View {affectedRows.length} affected issues →
              </button>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-[var(--border-hairline)] flex items-center justify-end gap-2 text-xs">
            <button onClick={onClose} className="px-4 py-2 rounded-lg aether-subtle font-medium cursor-pointer">
              Cancel
            </button>
            <button
              disabled={refreshing || activePropsSet.size === 0}
              onClick={() => {
                onConfirm(direction, Array.from(activePropsSet), plannerDateTarget);
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              {refreshing ? 'Refreshing Cache...' : `Confirm & Sync (${affectedRows.length})`}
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
            className="aether-card w-full max-w-6xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
          >
            <div className="prism-hairline" />
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
              <div>
                <h3 className="font-serif-display text-xl font-semibold">
                  Affected Issues Preview ({affectedRows.length})
                </h3>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  <span className="text-[var(--status-red)] font-semibold">Red</span> = Old Value to be replaced &bull;{' '}
                  <span className="text-[var(--status-green)] font-semibold">Green</span> = New Value
                </p>
              </div>
              <button
                onClick={() => setShowAffectedPopup(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <SortableFilterTable
                rows={affectedRows}
                columns={columns}
                rowKey={(r) => r.key}
                defaultSortKey="start_date"
                defaultSortDir="asc"
                emptyMessage="No issues differ for the currently checked properties."
              />
            </div>
            <div className="px-6 py-4 border-t border-[var(--border-hairline)] flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => {
                  setShowAffectedPopup(false);
                  onClose();
                }}
                className="px-4 py-2 rounded-lg aether-subtle font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={refreshing || activePropsSet.size === 0}
                onClick={() => {
                  setShowAffectedPopup(false);
                  onConfirm(direction, Array.from(activePropsSet), plannerDateTarget);
                  onClose();
                }}
                className="px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                {refreshing ? 'Refreshing Cache...' : `Confirm & Sync (${affectedRows.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};
