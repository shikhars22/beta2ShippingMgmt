import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronRight, ExternalLink, Filter, Flag, User, X } from 'lucide-react';
import { IssueItem, RGBColor } from '../types';

const JIRA_BROWSE = 'https://aether-semiconductors.atlassian.net/browse/';

interface GanttTimelineProps {
  issues: IssueItem[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  waveFilter: string;
  setWaveFilter: (v: string) => void;
  rgbFilter: string;
  setRgbFilter: (v: string) => void;
  onlyGates: boolean;
  setOnlyGates: (v: boolean) => void;
  activeGateFilter: { key: string; feederKeys: string[] } | null;
  onClearGateFilter: () => void;
  selectedIdx: number;
  setSelectedIdx: (idx: number) => void;
  openSelectedTrigger: number;
}

const RGB_STYLES: Record<RGBColor, { bar: string; badge: string; label: string }> = {
  red: {
    bar: 'bg-[var(--status-red)]',
    badge: 'bg-[var(--status-red-bg)] text-[var(--status-red)] border-[var(--status-red-border)]',
    label: 'Red (Risk / Overdue)',
  },
  green: {
    bar: 'bg-[var(--status-green)]',
    badge: 'bg-[var(--status-green-bg)] text-[var(--status-green)] border-[var(--status-green-border)]',
    label: 'Green (On Track)',
  },
  blue: {
    bar: 'bg-[var(--status-blue)]',
    badge: 'bg-[var(--status-blue-bg)] text-[var(--status-blue)] border-[var(--status-blue-border)]',
    label: 'Blue (Done / Future)',
  },
};

export const GanttTimeline: React.FC<GanttTimelineProps> = ({
  issues,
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

  const owners = useMemo(() => {
    const set = new Set(issues.map((i) => i.owner_name).filter(Boolean));
    return Array.from(set).sort();
  }, [issues]);

  const filteredIssues = useMemo(() => {
    return issues
      .filter((i) => i.issuetype !== 'Epic' && (i.start_date || i.due_date))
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

  // Clamp selectedIdx when filter changes
  useEffect(() => {
    if (selectedIdx >= filteredIssues.length) {
      setSelectedIdx(Math.max(0, filteredIssues.length - 1));
    }
  }, [filteredIssues.length, selectedIdx, setSelectedIdx]);

  // Open selected issue when Enter is pressed
  useEffect(() => {
    if (openSelectedTrigger > 0 && filteredIssues[selectedIdx]) {
      setSelectedIssue(filteredIssues[selectedIdx]);
    }
  }, [openSelectedTrigger]);

  // Esc closes drawer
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

  const { minMs, maxMs, ticks } = useMemo(() => {
    const dates: number[] = [];
    filteredIssues.forEach((i) => {
      if (i.start_date) dates.push(new Date(i.start_date).getTime());
      if (i.due_date) dates.push(new Date(i.due_date).getTime());
      if (i.planner_start) dates.push(new Date(i.planner_start).getTime());
      if (i.planner_due) dates.push(new Date(i.planner_due).getTime());
    });
    const minD = dates.length ? Math.min(...dates) : new Date('2026-11-18').getTime();
    const maxD = dates.length ? Math.max(...dates) : new Date('2027-02-18').getTime();
    const pad = 2 * 86400000;
    const startMs = minD - pad;
    const endMs = maxD + pad;

    const tickArr: Array<{ label: string; pct: number }> = [];
    const span = endMs - startMs || 1;
    const stepDays = 14;
    for (let t = startMs; t <= endMs; t += stepDays * 86400000) {
      const d = new Date(t);
      tickArr.push({
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        pct: ((t - startMs) / span) * 100,
      });
    }
    return { minMs: startMs, maxMs: endMs, ticks: tickArr };
  }, [filteredIssues]);

  const spanMs = maxMs - minMs || 1;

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
              <span className="text-xs text-[var(--ink-muted)]">({filteredIssues.length} tasks)</span>
            </div>
            {!collapsed && (
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Use <kbd className="px-1 rounded aether-subtle font-mono">J</kbd>/<kbd className="px-1 rounded aether-subtle font-mono">K</kbd> to select &bull; <kbd className="px-1 rounded aether-subtle font-mono">Enter</kbd> to inspect
              </p>
            )}
          </div>
        </button>

        {/* Filter Bar */}
        {!collapsed && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {activeGateFilter && (
              <button
                onClick={onClearGateFilter}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--status-blue-bg)] text-[var(--status-blue)] border border-[var(--status-blue-border)] font-medium"
              >
                Gate {activeGateFilter.key} Feeders ({activeGateFilter.feederKeys.length})
                <X className="w-3 h-3" />
              </button>
            )}

            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg aether-subtle">
              <Filter className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              <select
                value={waveFilter}
                onChange={(e) => setWaveFilter(e.target.value)}
                className="bg-transparent outline-none font-medium"
              >
                <option value="ALL">All Waves (W)</option>
                <option value="Wave 1">Wave 1</option>
                <option value="Wave 2">Wave 2</option>
                <option value="Shared">Shared</option>
              </select>
            </div>

            <select
              value={rgbFilter}
              onChange={(e) => setRgbFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg aether-subtle outline-none font-medium"
            >
              <option value="ALL">All Health (F)</option>
              <option value="red">Red Only</option>
              <option value="green">Green Only</option>
              <option value="blue">Blue Only</option>
            </select>

            <select
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg aether-subtle outline-none font-medium max-w-[155px]"
            >
              <option value="ALL">All Owners</option>
              {owners.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>

            <button
              onClick={() => setOnlyGates(!onlyGates)}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-medium transition ${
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

      {/* Gantt Grid */}
      {!collapsed && (
        <div className="mt-4 pt-4 border-t border-[var(--border-hairline)] overflow-x-auto">
          <div className="min-w-[820px]">
            <div className="grid grid-cols-12 pb-2 mb-2 border-b border-[var(--border-hairline)] text-[11px] font-medium text-[var(--ink-muted)]">
              <div className="col-span-4 pr-3">Task / Key / Owner ({filteredIssues.length})</div>
              <div className="col-span-8 relative h-5">
                {ticks.map((tk, idx) => (
                  <span
                    key={idx}
                    style={{ left: `${tk.pct}%` }}
                    className="absolute -translate-x-1/2 whitespace-nowrap"
                  >
                    {tk.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-[var(--border-hairline)] pr-1">
              {filteredIssues.map((iss, idx) => {
                const jiraPos = getBarPos(iss.start_date, iss.due_date);
                const plannerPos = getBarPos(iss.planner_start, iss.planner_due);
                const style = RGB_STYLES[iss.rgb];
                const isSelected = idx === selectedIdx;

                return (
                  <div
                    key={iss.key}
                    onClick={() => {
                      setSelectedIdx(idx);
                      setSelectedIssue(iss);
                    }}
                    className={`grid grid-cols-12 items-center py-2.5 cursor-pointer transition rounded-lg px-2 ${
                      isSelected
                        ? 'bg-[var(--surface-subtle)] ring-1 ring-[var(--ink)]/30'
                        : 'hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <div className="col-span-4 pr-3 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`${JIRA_BROWSE}${iss.key}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-[var(--status-blue)] hover:underline shrink-0"
                        >
                          {iss.key}
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        {iss.flagged && <Flag className="w-3 h-3 text-[var(--status-red)] fill-[var(--status-red)] shrink-0" />}
                        {iss.is_gate && (
                          <span className="px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider rounded bg-[var(--ink)] text-[var(--canvas)]">
                            Gate
                          </span>
                        )}
                        <span className={`px-1.5 py-0.5 text-[9px] font-semibold uppercase rounded border ${style.badge}`}>
                          {iss.rgb}
                        </span>
                      </div>
                      <p className="text-xs font-medium truncate mt-0.5" title={iss.summary}>
                        {iss.summary}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1 mt-0.5">
                        <User className="w-3 h-3" /> {iss.owner_name} &bull; {iss.status}
                      </p>
                    </div>

                    <div className="col-span-8 relative h-8 flex flex-col justify-center">
                      {ticks.map((tk, tIdx) => (
                        <div
                          key={tIdx}
                          style={{ left: `${tk.pct}%` }}
                          className="absolute top-0 bottom-0 w-px bg-[var(--border-hairline)] opacity-60"
                        />
                      ))}
                      {jiraPos && (
                        <div
                          style={jiraPos}
                          title={`Jira: ${iss.start_date || '?'} → ${iss.due_date || '?'}`}
                          className={`relative h-3.5 rounded-full ${style.bar} opacity-90 shadow-xs`}
                        />
                      )}
                      {plannerPos && (
                        <div
                          style={plannerPos}
                          title={`Planner: ${iss.planner_start || '?'} → ${iss.planner_due || '?'}`}
                          className="relative h-1.5 mt-1 rounded-full bg-[var(--ink)] opacity-45"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredIssues.length === 0 && (
                <div className="py-12 text-center text-sm text-[var(--ink-muted)]">
                  No tasks match the selected filters.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Task Detail Modal */}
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
                  className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)]"
                  title="Close (Esc)"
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
                    {selectedIssue.start_date || '—'} → {selectedIssue.due_date || '—'}
                  </span>
                </div>
                <div className="p-3 rounded-xl aether-subtle">
                  <span className="text-[var(--ink-muted)] block">Planner Live Dates</span>
                  <span className="font-semibold mt-0.5 block">
                    {selectedIssue.planner_start || '—'} → {selectedIssue.planner_due || '—'}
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
                className="px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium"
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
