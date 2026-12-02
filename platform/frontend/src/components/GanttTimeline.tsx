import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronRight, ExternalLink, Filter, Flag, User, X } from 'lucide-react';
import { IssueItem, RGBColor } from '../types';
import { formatDateDMY } from '../utils/formatDate';
import { FilterDropdown } from './FilterDropdown';

interface GanttTimelineProps {
  issues: IssueItem[];
  projectPhases?: Array<{ order: number; name: string; keywords: string[] }>;
  collapsed: boolean;
  onToggleCollapse: () => void;
  waveFilter: string;
  setWaveFilter: (v: string) => void;
  rgbFilter: string;
  setRgbFilter: (v: string) => void;
  onlyGates: boolean;
  setOnlyGates: (v: boolean) => void;
  activeGateFilter: { key: string; label: string; feederKeys: string[] } | null;
  onClearGateFilter: () => void;
  selectedIdx: number;
  setSelectedIdx: (idx: number) => void;
  openSelectedTrigger: number;
}

const JIRA_BROWSE = 'https://aether-semiconductors.atlassian.net/browse/';

const RGB_STYLES: Record<RGBColor, { bar: string; badge: string; label: string }> = {
  red: {
    bar: 'bg-[var(--status-red)]',
    badge: 'bg-[var(--status-red-bg)] text-[var(--status-red)] border-[var(--status-red-border)]',
    label: 'Red (Overdue / Conflict)',
  },
  green: {
    bar: 'bg-[var(--status-green)]',
    badge: 'bg-[var(--status-green-bg)] text-[var(--status-green)] border-[var(--status-green-border)]',
    label: 'Green (Active / On Track)',
  },
  blue: {
    bar: 'bg-[var(--status-blue)]',
    badge: 'bg-[var(--status-blue-bg)] text-[var(--status-blue)] border-[var(--status-blue-border)]',
    label: 'Blue (Done / Future W2)',
  },
};

export const GanttTimeline: React.FC<GanttTimelineProps> = ({
  issues,
  projectPhases = [],
  collapsed,
  onToggleCollapse,
  waveFilter,
  setWaveFilter,
  rgbFilter,
  setRgbFilter,
  onlyGates,
  setOnlyGates,
  activeGateFilter,
  onClearGateFilter,
  selectedIdx,
  setSelectedIdx,
  openSelectedTrigger,
}) => {
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [selectedIssue, setSelectedIssue] = useState<IssueItem | null>(null);
  const [expandedEpics, setExpandedEpics] = useState<Record<string, boolean>>({});

  const epics = useMemo(
    () => issues.filter((i) => i.issuetype === 'Epic'),
    [issues]
  );

  const owners = useMemo(() => {
    const set = new Set(issues.filter((i) => i.issuetype !== 'Epic').map((i) => i.owner_name).filter(Boolean));
    return Array.from(set).sort();
  }, [issues]);

  const filteredTasks = useMemo(() => {
    return issues
      .filter((i) => i.issuetype !== 'Epic' && i.issuetype !== 'Sub-task' && (i.start_date || i.due_date))
      .filter((i) =>
        activeGateFilter
          ? i.key === activeGateFilter.key || activeGateFilter.feederKeys.includes(i.key)
          : true
      )
      .filter((i) => (waveFilter === 'ALL' ? true : i.wave === waveFilter))
      .filter((i) => (rgbFilter === 'ALL' ? true : i.rgb === rgbFilter))
      .filter((i) => (ownerFilter === 'ALL' ? true : i.owner_name === ownerFilter))
      .filter((i) => (onlyGates ? i.is_gate : true))
      .sort((a, b) => (a.start_date || a.due_date || '').localeCompare(b.start_date || b.due_date || ''));
  }, [issues, activeGateFilter, waveFilter, rgbFilter, ownerFilter, onlyGates]);

  // Group filtered tasks under their parent Epic (sorted by project phase order; tasks sorted by due date asc)
  const epicGroups = useMemo(() => {
    const groups: Array<{ epic: IssueItem; tasks: IssueItem[]; start: string | null; due: string | null; phaseOrder: number }> = [];
    const byEpic: Record<string, IssueItem[]> = {};
    filteredTasks.forEach((t) => {
      const pk = t.parent_key || 'OTHER';
      if (!byEpic[pk]) byEpic[pk] = [];
      byEpic[pk].push(t);
    });

    const getPhaseOrder = (summary: string) => {
      const low = summary.toLowerCase();
      for (const ph of projectPhases) {
        if (ph.keywords.some((kw) => low.includes(kw.toLowerCase()))) {
          return ph.order;
        }
      }
      return 999;
    };

    const sortByDueAsc = (list: IssueItem[]) =>
      [...list].sort((a, b) =>
        (a.due_date || a.start_date || '9999-12-31').localeCompare(b.due_date || b.start_date || '9999-12-31')
      );

    epics.forEach((ep) => {
      const list = sortByDueAsc(byEpic[ep.key] || []);
      if (list.length === 0) return;
      const starts = list.map((t) => t.start_date || t.due_date).filter(Boolean) as string[];
      const dues = list.map((t) => t.due_date || t.start_date).filter(Boolean) as string[];
      groups.push({
        epic: ep,
        tasks: list,
        start: starts.length ? starts.sort()[0] : ep.start_date,
        due: dues.length ? dues.sort()[dues.length - 1] : ep.due_date,
        phaseOrder: getPhaseOrder(ep.summary),
      });
    });

    if (byEpic['OTHER']?.length) {
      const list = sortByDueAsc(byEpic['OTHER']);
      const starts = list.map((t) => t.start_date || t.due_date).filter(Boolean) as string[];
      const dues = list.map((t) => t.due_date || t.start_date).filter(Boolean) as string[];
      groups.push({
        epic: {
          key: 'OTHER',
          summary: 'General / Unlinked Tasks',
          status: 'Active',
          issuetype: 'Epic',
          parent_key: null,
          start_date: null,
          due_date: null,
          planner_start: null,
          planner_due: null,
          owner_name: 'Team',
          owner_email: '',
          labels: [],
          wave: 'General',
          is_gate: false,
          comments_count: 0,
          rgb: 'green',
        },
        tasks: list,
        start: starts.length ? starts.sort()[0] : null,
        due: dues.length ? dues.sort()[dues.length - 1] : null,
        phaseOrder: 1000,
      });
    }
    groups.sort((a, b) => a.phaseOrder - b.phaseOrder);
    return groups;
  }, [epics, filteredTasks, projectPhases]);

  const allEpicsExpanded = epicGroups.length > 0 && epicGroups.every((g) => !!expandedEpics[g.epic.key]);
  const toggleAllEpics = () => {
    if (allEpicsExpanded) {
      setExpandedEpics({});
    } else {
      const next: Record<string, boolean> = {};
      epicGroups.forEach((g) => {
        next[g.epic.key] = true;
      });
      setExpandedEpics(next);
    }
  };

  // Auto-expand Epics when a specific filter is active
  useEffect(() => {
    if (activeGateFilter || onlyGates || rgbFilter !== 'ALL' || ownerFilter !== 'ALL') {
      const allOpen: Record<string, boolean> = {};
      epicGroups.forEach((g) => (allOpen[g.epic.key] = true));
      setExpandedEpics(allOpen);
    }
  }, [activeGateFilter, onlyGates, rgbFilter, ownerFilter, epicGroups]);

  // Visible flat list for keyboard J/K navigation
  const visibleTasks = useMemo(() => {
    const arr: IssueItem[] = [];
    epicGroups.forEach((g) => {
      if (expandedEpics[g.epic.key]) {
        arr.push(...g.tasks);
      }
    });
    return arr.length ? arr : filteredTasks;
  }, [epicGroups, expandedEpics, filteredTasks]);

  useEffect(() => {
    if (selectedIdx >= visibleTasks.length) {
      setSelectedIdx(Math.max(0, visibleTasks.length - 1));
    }
  }, [visibleTasks.length, selectedIdx, setSelectedIdx]);

  useEffect(() => {
    if (openSelectedTrigger > 0 && visibleTasks[selectedIdx]) {
      setSelectedIssue(visibleTasks[selectedIdx]);
    }
  }, [openSelectedTrigger]);

  useEffect(() => {
    if (!selectedIssue) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIssue(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [selectedIssue]);

  // Monthly Time Scale
  const { minMs, maxMs, monthTicks } = useMemo(() => {
    const dates: number[] = [];
    filteredTasks.forEach((i) => {
      if (i.start_date) dates.push(new Date(i.start_date).getTime());
      if (i.due_date) dates.push(new Date(i.due_date).getTime());
    });
    const minD = dates.length ? new Date(Math.min(...dates)) : new Date('2026-11-01');
    const maxD = dates.length ? new Date(Math.max(...dates)) : new Date('2027-02-28');

    const startMonth = new Date(minD.getFullYear(), minD.getMonth(), 1).getTime();
    const endMonth = new Date(maxD.getFullYear(), maxD.getMonth() + 1, 1).getTime();
    const span = endMonth - startMonth || 1;

    const mTicks: Array<{ label: string; leftPct: number; widthPct: number }> = [];
    let cur = new Date(minD.getFullYear(), minD.getMonth(), 1);
    while (cur.getTime() < endMonth) {
      const mStart = cur.getTime();
      const next = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
      const mEnd = Math.min(endMonth, next.getTime());
      mTicks.push({
        label: cur.toLocaleDateString('en-US', { month: 'long', year: '2-digit' }),
        leftPct: ((mStart - startMonth) / span) * 100,
        widthPct: ((mEnd - mStart) / span) * 100,
      });
      cur = next;
    }
    return { minMs: startMonth, maxMs: endMonth, monthTicks: mTicks };
  }, [filteredTasks]);

  const spanMs = maxMs - minMs || 1;
  const todayPct = useMemo(() => {
    const pct = ((Date.now() - minMs) / spanMs) * 100;
    return pct >= 0 && pct <= 100 ? pct : null;
  }, [minMs, spanMs]);

  const getBarPos = (startStr: string | null, dueStr: string | null) => {
    const s = startStr || dueStr;
    const e = dueStr || startStr;
    if (!s || !e) return null;
    const sMs = new Date(s).getTime();
    const eMs = new Date(e).getTime();
    const leftPct = Math.max(0, ((sMs - minMs) / spanMs) * 100);
    const widthPct = Math.max(1.2, ((Math.max(eMs, sMs + 86400000) - sMs) / spanMs) * 100);
    return { left: `${leftPct}%`, width: `${Math.min(100 - leftPct, widthPct)}%` };
  };

  return (
    <section className="aether-card rounded-2xl p-5 sm:p-6 shadow-xs">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <button
          onClick={onToggleCollapse}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
          title="Toggle Section 3 (Shortcut: 3)"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />
          )}
          <Calendar className="w-4 h-4 text-[var(--ink-muted)]" />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif-display text-xl sm:text-2xl font-semibold">
                Realistic Timeline &amp; Red / Green / Blue Gantt
              </h2>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded aether-subtle text-[var(--ink-muted)]">3</kbd>
              <span className="text-xs text-[var(--ink-muted)]">({epicGroups.length} Epics &bull; {filteredTasks.length} Tasks)</span>
            </div>
          </div>
        </button>

        {/* Custom Styled Filters (Light & Dark Mode Safe) */}
        {!collapsed && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {activeGateFilter && (
              <button
                onClick={onClearGateFilter}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--status-blue-bg)] text-[var(--status-blue)] border border-[var(--status-blue-border)] font-medium cursor-pointer"
              >
                {activeGateFilter.label} ({activeGateFilter.feederKeys.length})
                <X className="w-3 h-3" />
              </button>
            )}

            <FilterDropdown
              value={waveFilter}
              onChange={setWaveFilter}
              icon={<Filter className="w-3.5 h-3.5 text-[var(--ink-muted)]" />}
              minWidthClass="min-w-[145px]"
              options={[
                { value: 'ALL', label: 'All Waves (W)' },
                { value: 'Wave 1', label: 'Wave 1' },
                { value: 'Wave 2', label: 'Wave 2' },
                { value: 'Shared', label: 'Shared' },
              ]}
            />

            <FilterDropdown
              value={rgbFilter}
              onChange={setRgbFilter}
              minWidthClass="min-w-[145px]"
              options={[
                { value: 'ALL', label: 'All Health (F)' },
                { value: 'red', label: 'Red Only (Risks)' },
                { value: 'green', label: 'Green Only (Active)' },
                { value: 'blue', label: 'Blue Only (Done/W2)' },
              ]}
            />

            <FilterDropdown
              value={ownerFilter}
              onChange={setOwnerFilter}
              minWidthClass="min-w-[165px]"
              options={[
                { value: 'ALL', label: 'All Owners' },
                ...owners.map((o) => ({ value: o, label: o })),
              ]}
            />

            <button
              onClick={() => setOnlyGates(!onlyGates)}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                onlyGates
                  ? 'bg-[var(--ink)] text-[var(--canvas)] border-transparent'
                  : 'aether-subtle hover:opacity-80'
              }`}
              title="Toggle Gates Only (Shortcut: G)"
            >
              <Flag className="w-3 h-3" />
              Gates (G)
            </button>
          </div>
        )}
      </div>

      {/* Compact R/G/B Legend inside Gantt */}
      {!collapsed && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-red)] inline-block" />
              <strong>Red:</strong> Overdue / Conflict
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-green)] inline-block" />
              <strong>Green:</strong> Active (In Progress or Start &le; Today)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-blue)] inline-block" />
              <strong>Blue:</strong> Done or Future (Start &gt; Today, not In Progress)
            </span>
          </div>
          <span>Click an Epic row to expand/collapse tasks</span>
        </div>
      )}

      {/* Collapsible Epics + Monthly Gantt Grid */}
      {!collapsed && (
        <div className="mt-3 pt-3 border-t border-[var(--border-hairline)] overflow-x-auto">
          <div className="min-w-[860px]">
            {/* Monthly Header */}
            <div className="grid grid-cols-12 pb-2 mb-1 border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--ink-muted)]">
              <div className="col-span-4 pr-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleAllEpics}
                  title={allEpicsExpanded ? 'Collapse all epics' : 'Expand all epics'}
                  className="p-0.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {allEpicsExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                <span>Epic / Work Item</span>
              </div>
              <div className="col-span-8 relative h-5 flex">
                {monthTicks.map((mt, idx) => (
                  <div
                    key={idx}
                    style={{ width: `${mt.widthPct}%` }}
                    className="border-l border-[var(--border-hairline)] pl-2 truncate"
                  >
                    {mt.label}
                  </div>
                ))}
                {todayPct !== null && (
                  <div
                    style={{ left: `${todayPct}%` }}
                    className="absolute top-0 bottom-0 border-l-2 border-[var(--status-red)] z-10 pointer-events-none"
                    title="Today"
                  >
                    <span className=" -translate-x-1/2 -top-1 relative inline-block px-1 py-0 text-[9px] font-bold rounded bg-[var(--status-red)] text-white">
                      Today
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Epic Rows */}
            <div className="max-h-[460px] overflow-y-auto divide-y divide-[var(--border-hairline)] pr-1">
              {epicGroups.map((grp) => {
                const ep = grp.epic;
                const isExpanded = !!expandedEpics[ep.key];
                const epBar = getBarPos(grp.start, grp.due);

                return (
                  <div key={ep.key}>
                    {/* Epic Parent Row */}
                    <div
                      onClick={() => setExpandedEpics((p) => ({ ...p, [ep.key]: !p[ep.key] }))}
                      className="grid grid-cols-12 items-center py-2.5 px-1.5 cursor-pointer hover:bg-[var(--surface-subtle)] transition font-medium"
                    >
                      <div className="col-span-4 pr-3 flex items-center gap-1.5 min-w-0">
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                        )}
                        {ep.key !== 'OTHER' && (
                          <a
                            href={`${JIRA_BROWSE}${ep.key}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="font-mono text-[11px] font-bold text-[var(--status-blue)] hover:underline shrink-0"
                          >
                            {ep.key}
                          </a>
                        )}
                        <span className="text-xs font-semibold truncate">{ep.summary}</span>
                        <span className="text-[10px] text-[var(--ink-muted)] shrink-0">({grp.tasks.length})</span>
                      </div>

                      <div className="col-span-8 relative h-6 flex items-center">
                        {monthTicks.map((mt, mIdx) => (
                          <div
                            key={mIdx}
                            style={{ left: `${mt.leftPct}%` }}
                            className="absolute top-0 bottom-0 w-px bg-[var(--border-hairline)] opacity-60"
                          />
                        ))}
                        {todayPct !== null && (
                          <div
                            style={{ left: `${todayPct}%` }}
                            className="absolute top-0 bottom-0 border-l-2 border-dashed border-[var(--status-red)]/70 z-10 pointer-events-none"
                          />
                        )}
                        {epBar && (() => {
                          const total = grp.tasks.length || 1;
                          const redCnt = grp.tasks.filter((t) => t.rgb === 'red').length;
                          const greenCnt = grp.tasks.filter((t) => t.rgb === 'green').length;
                          const blueCnt = grp.tasks.filter((t) => t.rgb === 'blue').length;
                          const allDone = grp.tasks.every((t) => t.status === 'Done');
                          const greenPct = Math.round((greenCnt / total) * 100);
                          const bluePct = 100 - greenPct;

                          if (redCnt > 0) {
                            return (
                              <div
                                style={epBar}
                                title={`Epic Window: ${formatDateDMY(grp.start)} → ${formatDateDMY(grp.due)} (${redCnt} Red risk)`}
                                className="relative h-3 rounded-full bg-[var(--status-red)] opacity-90 shadow-xs"
                              />
                            );
                          }
                          if (allDone || (greenCnt === 0 && blueCnt > 0)) {
                            return (
                              <div
                                style={epBar}
                                title={`Epic Window: ${formatDateDMY(grp.start)} → ${formatDateDMY(grp.due)} (100% Done / Future)`}
                                className="relative h-3 rounded-full bg-[var(--status-blue)] opacity-90 shadow-xs"
                              />
                            );
                          }
                          return (
                            <div
                              style={epBar}
                              title={`Epic Window: ${formatDateDMY(grp.start)} → ${formatDateDMY(grp.due)} (${greenPct}% Green, ${bluePct}% Blue)`}
                              className="relative h-3 rounded-full overflow-hidden flex opacity-90 shadow-xs"
                            >
                              {greenPct > 0 && <div style={{ width: `${greenPct}%` }} className="h-full bg-[var(--status-green)]" />}
                              {bluePct > 0 && <div style={{ width: `${bluePct}%` }} className="h-full bg-[var(--status-blue)]" />}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Expanded Child Tasks */}
                    {isExpanded &&
                      grp.tasks.map((iss) => {
                        const jiraPos = getBarPos(iss.start_date, iss.due_date);
                        const plannerPos = getBarPos(iss.planner_start, iss.planner_due);
                        const style = RGB_STYLES[iss.rgb];
                        const vIdx = visibleTasks.findIndex((vt) => vt.key === iss.key);
                        const isSelected = vIdx === selectedIdx;

                        return (
                          <div
                            key={iss.key}
                            onClick={() => {
                              if (vIdx >= 0) setSelectedIdx(vIdx);
                              setSelectedIssue(iss);
                            }}
                            className={`grid grid-cols-12 items-center py-1 pl-5 pr-2 cursor-pointer transition rounded-lg ${
                              isSelected
                                ? 'bg-[var(--surface-subtle)] ring-1 ring-[var(--ink)]/30'
                                : 'hover:bg-[var(--surface-subtle)]/70'
                            }`}
                          >
                            <div className="col-span-4 pr-2 min-w-0 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <a
                                  href={`${JIRA_BROWSE}${iss.key}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-[var(--status-blue)] hover:underline shrink-0"
                                >
                                  {iss.key}
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                                {iss.flagged && <Flag className="w-2.5 h-2.5 text-[var(--status-red)] fill-[var(--status-red)] shrink-0" />}
                                {iss.is_gate && (
                                  <span className="px-1 py-0 text-[9px] font-semibold uppercase rounded bg-[var(--ink)] text-[var(--canvas)] shrink-0">
                                    Gate
                                  </span>
                                )}
                                <span className="text-[11px] truncate" title={iss.summary}>
                                  {iss.summary}
                                </span>
                              </div>
                              <span className="text-[10px] text-[var(--ink-muted)] inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                                <User className="w-2.5 h-2.5" />
                                {iss.owner_name.split(' ')[0]} &bull; {iss.status}
                              </span>
                            </div>

                            <div className="col-span-8 relative h-5 flex flex-col justify-center">
                              {monthTicks.map((mt, mIdx) => (
                                <div
                                  key={mIdx}
                                  style={{ left: `${mt.leftPct}%` }}
                                  className="absolute top-0 bottom-0 w-px bg-[var(--border-hairline)] opacity-50"
                                />
                              ))}
                              {todayPct !== null && (
                                <div
                                  style={{ left: `${todayPct}%` }}
                                  className="absolute top-0 bottom-0 border-l-2 border-dashed border-[var(--status-red)]/60 z-10 pointer-events-none"
                                />
                              )}
                              {jiraPos && (
                                <div
                                  style={jiraPos}
                                  title={`Jira: ${formatDateDMY(iss.start_date)} → ${formatDateDMY(iss.due_date)}`}
                                  className={`relative h-2 rounded-full ${style.bar} opacity-90 shadow-xs`}
                                />
                              )}
                              {plannerPos && (
                                <div
                                  style={plannerPos}
                                  title={`Planner: ${formatDateDMY(iss.planner_start)} → ${formatDateDMY(iss.planner_due)}`}
                                  className="relative h-1 mt-1 rounded-full bg-[var(--ink)] opacity-45"
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                );
              })}

              {epicGroups.length === 0 && (
                <div className="py-12 text-center text-sm text-[var(--ink-muted)]">
                  No tasks match the selected filters.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Task Detail Drawer */}
      {selectedIssue && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
          onClick={() => setSelectedIssue(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="aether-card w-full max-w-md h-full p-6 overflow-y-auto shadow-2xl flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2">
                  <a
                    href={`${JIRA_BROWSE}${selectedIssue.key}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-sm font-bold text-[var(--status-blue)] hover:underline"
                  >
                    {selectedIssue.key}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <span className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded border ${RGB_STYLES[selectedIssue.rgb].badge}`}>
                    {RGB_STYLES[selectedIssue.rgb].label}
                  </span>
                </div>
                <button
                  onClick={() => setSelectedIssue(null)}
                  className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <h3 className="font-serif-display text-xl font-semibold mt-4">{selectedIssue.summary}</h3>

              <div className="grid grid-cols-2 gap-3 mt-5 text-xs">
                <div className="p-3 rounded-xl aether-subtle">
                  <span className="text-[var(--ink-muted)] block">Status</span>
                  <span className="font-semibold mt-0.5 block">{selectedIssue.status}</span>
                </div>
                <div className="p-3 rounded-xl aether-subtle">
                  <span className="text-[var(--ink-muted)] block">Owner (AssignedTo)</span>
                  <span className="font-semibold mt-0.5 block">{selectedIssue.owner_name}</span>
                </div>
                <div className="p-3 rounded-xl aether-subtle">
                  <span className="text-[var(--ink-muted)] block">Jira Schedule</span>
                  <span className="font-semibold mt-0.5 block">
                    {formatDateDMY(selectedIssue.start_date)} → {formatDateDMY(selectedIssue.due_date)}
                  </span>
                </div>
                <div className="p-3 rounded-xl aether-subtle">
                  <span className="text-[var(--ink-muted)] block">Planner Live Dates</span>
                  <span className="font-semibold mt-0.5 block">
                    {formatDateDMY(selectedIssue.planner_start)} → {formatDateDMY(selectedIssue.planner_due)}
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <span className="text-xs font-medium text-[var(--ink-muted)] block mb-2">Labels &amp; Tags</span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedIssue.labels.map((lbl) => (
                    <span key={lbl} className="px-2.5 py-1 rounded-full text-[11px] aether-subtle font-medium">
                      {lbl}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs text-[var(--ink-muted)]">
              <span>Press <kbd className="px-1.5 py-0.5 rounded aether-subtle font-mono">Esc</kbd> to close</span>
              <button
                onClick={() => setSelectedIssue(null)}
                className="px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
