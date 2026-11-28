import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { AetherLogo } from './components/AetherLogo';
import { AddProjectModal } from './components/AddProjectModal';
import { GanttTimeline } from './components/GanttTimeline';
import { ReportModal } from './components/ReportModal';
import { ProjectSnapshot, ProjectSummary, SyncDiff, ViewMode } from './types';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('aether-theme') === 'dark';
  });
  const [viewMode, setViewMode] = useState<ViewMode>('standup');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('b2s');
  const [snapshot, setSnapshot] = useState<ProjectSnapshot | null>(null);
  const [syncDiff, setSyncDiff] = useState<SyncDiff | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncingAction, setSyncingAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [addProjectOpen, setAddProjectOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('aether-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('aether-theme', 'light');
    }
  }, [darkMode]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadProjects = async () => {
    const res = await fetch('/api/projects');
    const data = await res.json();
    setProjects(data.projects || []);
    if (data.active_project_id && !activeProjectId) {
      setActiveProjectId(data.active_project_id);
    }
  };

  const loadSnapshot = async (pid: string) => {
    setLoading(true);
    try {
      const [snapRes, diffRes] = await Promise.all([
        fetch(`/api/projects/${pid}/snapshot`),
        fetch(`/api/projects/${pid}/sync-diff`),
      ]);
      if (snapRes.ok) setSnapshot(await snapRes.json());
      if (diffRes.ok) setSyncDiff(await diffRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (activeProjectId) {
      loadSnapshot(activeProjectId);
    }
  }, [activeProjectId]);

  const handleRefreshCache = async () => {
    setSyncingAction('refresh');
    try {
      const res = await fetch(`/api/projects/${activeProjectId}/refresh`, { method: 'POST' });
      if (res.ok) {
        const snap = await res.json();
        setSnapshot(snap);
        const diffRes = await fetch(`/api/projects/${activeProjectId}/sync-diff`);
        if (diffRes.ok) setSyncDiff(await diffRes.json());
        showToast('Cache refreshed from live Jira & Teams Planner.');
      }
    } finally {
      setSyncingAction(null);
    }
  };

  const handleSync = async (direction: 'jira-to-planner' | 'planner-to-jira') => {
    setSyncingAction(direction);
    try {
      const res = await fetch(`/api/projects/${activeProjectId}/sync/${direction}`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.snapshot) {
        setSnapshot(data.snapshot);
        const diffRes = await fetch(`/api/projects/${activeProjectId}/sync-diff`);
        if (diffRes.ok) setSyncDiff(await diffRes.json());
        showToast(
          direction === 'jira-to-planner'
            ? 'Synced Jira → Teams Planner successfully.'
            : 'Synced Teams Planner → Jira (dates & comments) successfully.'
        );
      } else {
        showToast(data.detail || 'Sync failed');
      }
    } finally {
      setSyncingAction(null);
    }
  };

  const m = snapshot?.metrics;
  const doneCount = m?.status_counts?.['Done'] || 0;
  const completionPct = m?.total_issues ? Math.round((doneCount / m.total_issues) * 100) : 0;
  const redIssues = snapshot?.issues.filter((i) => i.rgb === 'red' && i.issuetype !== 'Epic') || [];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Subtle Prismatic Top Hairline */}
      <div className="prism-hairline w-full sticky top-0 z-40" />

      {/* 1. Top Command & Project Switcher Bar */}
      <header className="aether-card sticky top-[2px] z-30 border-x-0 border-t-0 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          {/* Brand + Project Selector */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2.5">
              <AetherLogo size={32} />
              <div>
                <span className="font-serif-display text-lg font-bold tracking-tight block leading-none">
                  Aether
                </span>
                <span className="text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] font-medium">
                  Project Command
                </span>
              </div>
            </div>

            <div className="h-6 w-px bg-[var(--border-hairline)] hidden sm:block" />

            <div className="flex items-center gap-1.5">
              <select
                value={activeProjectId}
                onChange={(e) => setActiveProjectId(e.target.value)}
                className="px-3 py-1.5 rounded-lg aether-subtle text-xs font-semibold outline-none cursor-pointer"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
              <button
                onClick={() => setAddProjectOpen(true)}
                title="Register New Project"
                className="p-1.5 rounded-lg aether-subtle hover:opacity-80 transition"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Controls: View Mode, Sync Actions, Report, Theme */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Audience Mode Toggle */}
            <div className="flex items-center p-0.5 rounded-lg aether-subtle text-xs">
              <button
                onClick={() => setViewMode('standup')}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  viewMode === 'standup' ? 'bg-[var(--ink)] text-[var(--canvas)]' : 'text-[var(--ink-muted)]'
                }`}
              >
                Standup
              </button>
              <button
                onClick={() => setViewMode('owner')}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  viewMode === 'owner' ? 'bg-[var(--ink)] text-[var(--canvas)]' : 'text-[var(--ink-muted)]'
                }`}
              >
                Owner View
              </button>
            </div>

            <button
              onClick={handleRefreshCache}
              disabled={syncingAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg aether-subtle text-xs font-medium hover:opacity-80 disabled:opacity-50"
              title="Refresh cached snapshot from Jira & Planner"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAction === 'refresh' ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              onClick={() => handleSync('jira-to-planner')}
              disabled={syncingAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg aether-subtle text-xs font-medium hover:opacity-80 disabled:opacity-50"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {syncingAction === 'jira-to-planner' ? 'Syncing...' : 'Jira → Planner'}
            </button>

            <button
              onClick={() => handleSync('planner-to-jira')}
              disabled={syncingAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg aether-subtle text-xs font-medium hover:opacity-80 disabled:opacity-50"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {syncingAction === 'planner-to-jira' ? 'Syncing...' : 'Planner → Jira'}
            </button>

            <button
              onClick={() => setReportOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--ink)] text-[var(--canvas)] text-xs font-medium hover:opacity-90"
            >
              <FileText className="w-3.5 h-3.5" />
              Generate Report
            </button>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg aether-subtle hover:opacity-80 transition"
              aria-label="Toggle Light/Dark Mode"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[var(--ink)] text-[var(--canvas)] text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {loading && !snapshot ? (
          <div className="py-24 text-center text-sm text-[var(--ink-muted)]">Loading cached project intelligence...</div>
        ) : snapshot ? (
          <>
            {/* Metadata & Cache Timestamp */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
              <span>
                Active Workspace: <strong className="text-[var(--ink)]">{snapshot.project_name}</strong> ({snapshot.project_code})
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Cached Snapshot: {new Date(snapshot.synced_at).toLocaleString()} &bull; 0 LLM tokens used
              </span>
            </div>

            {/* 2. Row 1: Executive Health KPI Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="aether-card rounded-2xl p-5">
                <span className="text-xs font-medium text-[var(--ink-muted)]">Realistic Target Releases</span>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="font-serif-display text-2xl font-bold">
                    {snapshot.wave_targets?.wave1_release || 'TBD'}
                  </span>
                  <span className="text-xs text-[var(--ink-muted)]">Wave 1</span>
                </div>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  Wave 2 Final Closeout: <strong className="text-[var(--ink)]">{snapshot.wave_targets?.wave2_release || 'TBD'}</strong>
                </p>
              </div>

              <div className="aether-card rounded-2xl p-5">
                <span className="text-xs font-medium text-[var(--ink-muted)]">Milestone Completion</span>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-serif-display text-2xl font-bold">{completionPct}%</span>
                  <span className="text-xs text-[var(--ink-muted)]">
                    ({doneCount} / {m?.total_issues} Done)
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[var(--surface-subtle)] mt-3 overflow-hidden">
                  <div className="h-full bg-[var(--status-blue)] rounded-full" style={{ width: `${completionPct}%` }} />
                </div>
              </div>

              <div className="aether-card rounded-2xl p-5">
                <span className="text-xs font-medium text-[var(--ink-muted)]">Red / Green / Blue Pulse</span>
                <div className="mt-2.5 flex items-center gap-2 text-xs font-semibold">
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--status-red-bg)] text-[var(--status-red)] border border-[var(--status-red-border)]">
                    {m?.rgb_counts.red} Red
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--status-green-bg)] text-[var(--status-green)] border border-[var(--status-green-border)]">
                    {m?.rgb_counts.green} Green
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--status-blue-bg)] text-[var(--status-blue)] border border-[var(--status-blue-border)]">
                    {m?.rgb_counts.blue} Blue
                  </span>
                </div>
                <p className="text-[11px] text-[var(--ink-muted)] mt-2">
                  Red = Conflict/Overdue &bull; Green = Active &bull; Blue = Done/Future
                </p>
              </div>

              <div className="aether-card rounded-2xl p-5">
                <span className="text-xs font-medium text-[var(--ink-muted)]">Jira ↔ Planner Parity</span>
                <div className="mt-2 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[var(--status-green)]" />
                  <span className="font-serif-display text-2xl font-bold">{m?.red_links_count}</span>
                  <span className="text-xs text-[var(--ink-muted)]">Red Link Conflicts</span>
                </div>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  {m?.planner_tasks_count} Active Planner Tasks &bull; {m?.total_links} Verified Links
                </p>
              </div>
            </section>

            {/* 3. Row 2: Stage-Gate Stepper */}
            <section className="aether-card rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[var(--ink-muted)]" />
                  <h2 className="font-serif-display text-xl font-semibold">Stage-Gate Governance (Gates 1–6 &amp; Shipping)</h2>
                </div>
                <span className="text-xs text-[var(--ink-muted)]">{snapshot.gates.length} Tracked Gates</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                {snapshot.gates.map((g) => (
                  <div key={g.key} className="p-3.5 rounded-xl aether-subtle flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[11px] font-bold">{g.key}</span>
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[var(--surface)] border border-[var(--border-hairline)]">
                        {g.wave}
                      </span>
                    </div>
                    <p className="text-xs font-semibold mt-2 line-clamp-2">{g.stage}</p>
                    <div className="mt-3 pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                      <span>{g.target_date || 'TBD'}</span>
                      <span
                        className={`font-semibold ${
                          g.rgb === 'red'
                            ? 'text-[var(--status-red)]'
                            : g.rgb === 'blue'
                            ? 'text-[var(--status-blue)]'
                            : 'text-[var(--status-green)]'
                        }`}
                      >
                        {g.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. Row 3: Interactive Red / Green / Blue Gantt Chart */}
            <GanttTimeline issues={snapshot.issues} />

            {/* 5. Row 4: Standup Triage & Sync Diff Panel */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left: Red Risks & Overdue Blockers */}
              <div className="aether-card rounded-2xl p-6">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[var(--status-red)]" />
                    <h2 className="font-serif-display text-xl font-semibold">
                      {viewMode === 'standup' ? 'Standup Blockers & Overdue Items' : 'Executive Risk Register (Red Items)'}
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-[var(--status-red)]">{redIssues.length} Flagged</span>
                </div>
                <div className="mt-4 max-h-[260px] overflow-y-auto divide-y divide-[var(--border-hairline)]">
                  {redIssues.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[var(--ink-muted)] flex flex-col items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-[var(--status-green)]" />
                      Zero Red risks or overdue blockers!
                    </div>
                  ) : (
                    redIssues.map((ri) => (
                      <div key={ri.key} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                        <div>
                          <span className="font-mono font-bold text-[var(--status-red)]">{ri.key}</span>{' '}
                          <span className="font-medium">{ri.summary}</span>
                          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                            Owner: {ri.owner_name} &bull; Status: {ri.status}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-[var(--ink-muted)]">
                          Due: {ri.due_date || 'None'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right: Dry-Run Sync Diff */}
              <div className="aether-card rounded-2xl p-6">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                  <div className="flex items-center gap-2">
                    <ArrowLeftRight className="w-4 h-4 text-[var(--ink-muted)]" />
                    <h2 className="font-serif-display text-xl font-semibold">Live Sync Diff Inspector</h2>
                  </div>
                  <span className="text-xs text-[var(--ink-muted)]">Dry-Run Parity</span>
                </div>
                <div className="mt-4 space-y-3 text-xs">
                  <div className="p-3.5 rounded-xl aether-subtle flex items-center justify-between">
                    <span>Not-Done Jira Tasks Missing in Teams Planner</span>
                    <span className="font-mono font-bold text-sm">
                      {syncDiff?.missing_not_done_for_planner.length ?? 0}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl aether-subtle flex items-center justify-between">
                    <span>Active Teams Planner Tasks Tracked</span>
                    <span className="font-mono font-bold text-sm">{syncDiff?.planner_tasks_active ?? 0}</span>
                  </div>
                  <div className="p-3.5 rounded-xl aether-subtle flex items-center justify-between">
                    <span>Jira Dependency Link Conflicts (Red Links)</span>
                    <span className="font-mono font-bold text-sm text-[var(--status-green)]">
                      {syncDiff?.red_links_count ?? 0}
                    </span>
                  </div>
                  {syncDiff && syncDiff.missing_not_done_for_planner.length > 0 && (
                    <div className="max-h-[110px] overflow-y-auto pt-1 space-y-1">
                      {syncDiff.missing_not_done_for_planner.map((mItem) => (
                        <div key={mItem.key} className="text-[11px] text-[var(--ink-muted)] truncate">
                          • <strong>{mItem.key}</strong> ({mItem.owner}): {mItem.summary}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 6. Row 5: Ownership & Accountability Matrix */}
            <section className="aether-card rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--ink-muted)]" />
                  <h2 className="font-serif-display text-xl font-semibold">Ownership &amp; Accountability Matrix</h2>
                </div>
                <span className="text-xs text-[var(--ink-muted)]">Jira AssignedTo ↔ Microsoft 365 AAD</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                      <th className="pb-2.5 font-medium">Owner</th>
                      <th className="pb-2.5 font-medium">Role / Domain</th>
                      <th className="pb-2.5 font-medium text-center">Total Tasks</th>
                      <th className="pb-2.5 font-medium text-center">Done</th>
                      <th className="pb-2.5 font-medium text-center">Wave 1</th>
                      <th className="pb-2.5 font-medium text-center">Wave 2</th>
                      <th className="pb-2.5 font-medium text-center">Overdue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {snapshot.owners.map((o) => (
                      <tr key={o.name} className="hover:bg-[var(--surface-subtle)] transition">
                        <td className="py-2.5 font-semibold">{o.name}</td>
                        <td className="py-2.5 text-[var(--ink-muted)]">{o.role}</td>
                        <td className="py-2.5 text-center font-mono">{o.total}</td>
                        <td className="py-2.5 text-center font-mono text-[var(--status-blue)]">{o.done}</td>
                        <td className="py-2.5 text-center font-mono">{o.wave1}</td>
                        <td className="py-2.5 text-center font-mono">{o.wave2}</td>
                        <td className="py-2.5 text-center font-mono">
                          <span className={o.overdue > 0 ? 'text-[var(--status-red)] font-bold' : 'text-[var(--status-green)]'}>
                            {o.overdue}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}
      </main>

      {/* Footer with Phase 2 Roadmap Note */}
      <footer className="border-t border-[var(--border-hairline)] py-4 px-6 text-xs text-[var(--ink-muted)]">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>Aether Semiconductors &bull; Project Command &amp; Sync Platform (Phase 1)</span>
          <span>Phase 2 Queued: SharePoint Employee Work Tracker Connector</span>
        </div>
      </footer>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        projectId={activeProjectId}
        viewMode={viewMode}
      />

      <AddProjectModal
        open={addProjectOpen}
        onClose={() => setAddProjectOpen(false)}
        onCreated={(newId) => {
          loadProjects();
          setActiveProjectId(newId);
        }}
      />
    </div>
  );
}
