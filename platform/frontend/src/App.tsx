import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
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
import { ShortcutsModal } from './components/ShortcutsModal';
import { ProjectSnapshot, ProjectSummary, SyncDiff, ViewMode } from './types';

type SectionKey = 'kpis' | 'gates' | 'gantt' | 'triage' | 'owners';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem('aether-theme') === 'dark');
  const [viewMode, setViewMode] = useState<ViewMode>('standup');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('b2s');
  const [snapshot, setSnapshot] = useState<ProjectSnapshot | null>(null);
  const [syncDiff, setSyncDiff] = useState<SyncDiff | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncingAction, setSyncingAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [reportOpen, setReportOpen] = useState(false);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Collapsible Sections
  const [collapsed, setCollapsed] = useState<Record<SectionKey, boolean>>({
    kpis: false,
    gates: false,
    gantt: false,
    triage: false,
    owners: false,
  });

  // Gantt Filters & Keyboard Selection
  const [waveFilter, setWaveFilter] = useState<string>('ALL');
  const [rgbFilter, setRgbFilter] = useState<string>('ALL');
  const [onlyGates, setOnlyGates] = useState<boolean>(false);
  const [activeGateFilter, setActiveGateFilter] = useState<{ key: string; feederKeys: string[] } | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [openSelectedTrigger, setOpenSelectedTrigger] = useState<number>(0);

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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const toggleSection = (key: SectionKey) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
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

  const handleRefreshCache = useCallback(async () => {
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
  }, [activeProjectId, showToast]);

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

  // Global Keyboard-First Navigation (Work Log Post Generator Style)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable) {
        return;
      }

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (shortcutsOpen || reportOpen || addProjectOpen) return;

      switch (e.key.toLowerCase()) {
        case 'j':
        case 'arrowdown':
          e.preventDefault();
          setSelectedIdx((i) => i + 1);
          break;
        case 'k':
        case 'arrowup':
          e.preventDefault();
          setSelectedIdx((i) => Math.max(0, i - 1));
          break;
        case 'enter':
          e.preventDefault();
          setOpenSelectedTrigger((n) => n + 1);
          break;
        case '1':
          toggleSection('kpis');
          break;
        case '2':
          toggleSection('gates');
          break;
        case '3':
          toggleSection('gantt');
          break;
        case '4':
          toggleSection('triage');
          break;
        case '5':
          toggleSection('owners');
          break;
        case 'c':
          setCollapsed({ kpis: true, gates: true, gantt: true, triage: true, owners: true });
          showToast('Collapsed all sections (Press E to expand)');
          break;
        case 'e':
          setCollapsed({ kpis: false, gates: false, gantt: false, triage: false, owners: false });
          showToast('Expanded all sections');
          break;
        case 'v':
          setViewMode((v) => (v === 'standup' ? 'owner' : 'standup'));
          break;
        case 't':
          setDarkMode((d) => !d);
          break;
        case 'r':
          handleRefreshCache();
          break;
        case 'p':
          e.preventDefault();
          setReportOpen(true);
          break;
        case 'g':
          setOnlyGates((g) => !g);
          break;
        case 'w': {
          const order = ['ALL', 'Wave 1', 'Wave 2', 'Shared'];
          setWaveFilter((curr) => order[(order.indexOf(curr) + 1) % order.length]);
          break;
        }
        case 'f': {
          const order = ['ALL', 'red', 'green', 'blue'];
          setRgbFilter((curr) => order[(order.indexOf(curr) + 1) % order.length]);
          break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [shortcutsOpen, reportOpen, addProjectOpen, handleRefreshCache, showToast]);

  const m = snapshot?.metrics;
  const doneCount = m?.status_counts?.['Done'] || 0;
  const completionPct = m?.total_issues ? Math.round((doneCount / m.total_issues) * 100) : 0;
  const redIssues = snapshot?.issues.filter((i) => i.rgb === 'red' && i.issuetype !== 'Epic') || [];

  return (
    <div className="min-h-screen flex flex-col pb-12">
      {/* Subtle Prismatic Top Hairline */}
      <div className="prism-hairline w-full sticky top-0 z-40" />

      {/* 1. Top Command & Project Switcher Bar */}
      <header className="aether-card sticky top-[2px] z-30 border-x-0 border-t-0 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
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
                onChange={(e) => {
                  setActiveProjectId(e.target.value);
                  setActiveGateFilter(null);
                }}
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
                className="p-1.5 rounded-lg aether-subtle hover:opacity-80 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-0.5 rounded-lg aether-subtle text-xs">
              <button
                onClick={() => setViewMode('standup')}
                className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  viewMode === 'standup' ? 'bg-[var(--ink)] text-[var(--canvas)]' : 'text-[var(--ink-muted)]'
                }`}
              >
                Standup
              </button>
              <button
                onClick={() => setViewMode('owner')}
                className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  viewMode === 'owner' ? 'bg-[var(--ink)] text-[var(--canvas)]' : 'text-[var(--ink-muted)]'
                }`}
              >
                Owner View
              </button>
            </div>

            <button
              onClick={handleRefreshCache}
              disabled={syncingAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg aether-subtle text-xs font-medium hover:opacity-80 disabled:opacity-50 cursor-pointer"
              title="Refresh cache (Shortcut: R)"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAction === 'refresh' ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              onClick={() => handleSync('jira-to-planner')}
              disabled={syncingAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg aether-subtle text-xs font-medium hover:opacity-80 disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {syncingAction === 'jira-to-planner' ? 'Syncing...' : 'Jira → Planner'}
            </button>

            <button
              onClick={() => handleSync('planner-to-jira')}
              disabled={syncingAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg aether-subtle text-xs font-medium hover:opacity-80 disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {syncingAction === 'planner-to-jira' ? 'Syncing...' : 'Planner → Jira'}
            </button>

            <button
              onClick={() => setReportOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--ink)] text-[var(--canvas)] text-xs font-medium hover:opacity-90 cursor-pointer"
              title="Generate Report (Shortcut: P)"
            >
              <FileText className="w-3.5 h-3.5" />
              Report (P)
            </button>

            <button
              onClick={() => setShortcutsOpen(true)}
              className="p-2 rounded-lg aether-subtle hover:opacity-80 transition cursor-pointer"
              title="Keyboard Shortcuts (Shortcut: ?)"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg aether-subtle hover:opacity-80 transition cursor-pointer"
              title="Toggle Theme (Shortcut: T)"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-16 right-5 z-50 px-4 py-2.5 rounded-xl bg-[var(--ink)] text-[var(--canvas)] text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {loading && !snapshot ? (
          <div className="py-24 text-center text-sm text-[var(--ink-muted)]">Loading cached project intelligence...</div>
        ) : snapshot ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
              <span>
                Active Workspace: <strong className="text-[var(--ink)]">{snapshot.project_name}</strong> ({snapshot.project_code})
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Cached Snapshot: {new Date(snapshot.synced_at).toLocaleString()} &bull; 0 LLM tokens used
              </span>
            </div>

            {/* Section 1: Collapsible Executive Health KPIs */}
            <section className="aether-card rounded-2xl p-5">
              <button
                onClick={() => toggleSection('kpis')}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  {collapsed.kpis ? <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />}
                  <h2 className="font-serif-display text-lg font-semibold">Executive Health &amp; Releases</h2>
                  <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded aether-subtle text-[var(--ink-muted)]">1</kbd>
                </div>
                {collapsed.kpis && (
                  <span className="text-xs text-[var(--ink-muted)]">
                    {completionPct}% Done &bull; {m?.rgb_counts.red} Red &bull; {m?.red_links_count} Conflicts
                  </span>
                )}
              </button>

              {!collapsed.kpis && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4 pt-4 border-t border-[var(--border-hairline)]">
                  <div className="p-4 rounded-xl aether-subtle">
                    <span className="text-xs font-medium text-[var(--ink-muted)]">Realistic Target Releases</span>
                    <div className="mt-1.5 flex items-baseline gap-2.5">
                      <span className="font-serif-display text-2xl font-bold">{snapshot.wave_targets?.wave1_release || 'TBD'}</span>
                      <span className="text-xs text-[var(--ink-muted)]">Wave 1</span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)] mt-1">
                      Wave 2 Final: <strong className="text-[var(--ink)]">{snapshot.wave_targets?.wave2_release || 'TBD'}</strong>
                    </p>
                  </div>

                  <div className="p-4 rounded-xl aether-subtle">
                    <span className="text-xs font-medium text-[var(--ink-muted)]">Milestone Completion</span>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="font-serif-display text-2xl font-bold">{completionPct}%</span>
                      <span className="text-xs text-[var(--ink-muted)]">({doneCount} / {m?.total_issues} Done)</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--surface)] mt-3 overflow-hidden">
                      <div className="h-full bg-[var(--status-blue)] rounded-full" style={{ width: `${completionPct}%` }} />
                    </div>
                  </div>

                  <div className="p-4 rounded-xl aether-subtle">
                    <span className="text-xs font-medium text-[var(--ink-muted)]">Red / Green / Blue Pulse</span>
                    <div className="mt-2 flex items-center gap-2 text-xs font-semibold">
                      <span className="px-2 py-0.5 rounded bg-[var(--status-red-bg)] text-[var(--status-red)] border border-[var(--status-red-border)]">
                        {m?.rgb_counts.red} Red
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--status-green-bg)] text-[var(--status-green)] border border-[var(--status-green-border)]">
                        {m?.rgb_counts.green} Green
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--status-blue-bg)] text-[var(--status-blue)] border border-[var(--status-blue-border)]">
                        {m?.rgb_counts.blue} Blue
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl aether-subtle">
                    <span className="text-xs font-medium text-[var(--ink-muted)]">Jira ↔ Planner Parity</span>
                    <div className="mt-1.5 flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[var(--status-green)]" />
                      <span className="font-serif-display text-2xl font-bold">{m?.red_links_count}</span>
                      <span className="text-xs text-[var(--ink-muted)]">Red Link Conflicts</span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)] mt-1">
                      {m?.planner_tasks_count} Planner Tasks &bull; {m?.total_links} Links
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Section 2: Collapsible Stage-Gate Stepper with Individual Gate Progress */}
            <section className="aether-card rounded-2xl p-5 sm:p-6">
              <button
                onClick={() => toggleSection('gates')}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  {collapsed.gates ? <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />}
                  <Layers className="w-4 h-4 text-[var(--ink-muted)]" />
                  <h2 className="font-serif-display text-xl font-semibold">
                    Stage-Gate Governance &amp; Individual Progress (Gates 1–6)
                  </h2>
                  <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded aether-subtle text-[var(--ink-muted)]">2</kbd>
                </div>
                <span className="text-xs text-[var(--ink-muted)]">
                  {snapshot.gates.length} Gates &bull; Click any gate to inspect feeding tasks
                </span>
              </button>

              {!collapsed.gates && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 mt-4 pt-4 border-t border-[var(--border-hairline)]">
                  {snapshot.gates.map((g) => {
                    const isActive = activeGateFilter?.key === g.key;
                    return (
                      <div
                        key={g.key}
                        onClick={() =>
                          setActiveGateFilter(isActive ? null : { key: g.key, feederKeys: g.feeder_keys || [] })
                        }
                        className={`p-3.5 rounded-xl aether-subtle flex flex-col justify-between cursor-pointer transition ${
                          isActive ? 'ring-2 ring-[var(--status-blue)]' : 'hover:opacity-90'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[11px] font-bold">{g.key}</span>
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[var(--surface)] border border-[var(--border-hairline)]">
                            {g.wave}
                          </span>
                        </div>
                        <p className="text-xs font-semibold mt-2 line-clamp-2">{g.stage}</p>

                        {/* Individual Gate Feeder Progress Bar */}
                        <div className="mt-3">
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="text-[var(--ink-muted)]">
                              {g.done_feeders ?? 0}/{g.total_feeders ?? 0} Feeders
                            </span>
                            <span className="font-mono font-bold">{g.progress_pct ?? 0}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[var(--surface)] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                (g.progress_pct ?? 0) === 100
                                  ? 'bg-[var(--status-blue)]'
                                  : g.rgb === 'red'
                                  ? 'bg-[var(--status-red)]'
                                  : 'bg-[var(--status-green)]'
                              }`}
                              style={{ width: `${g.progress_pct ?? 0}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                          <span>{g.target_date || 'TBD'}</span>
                          <span className="font-semibold">{g.status}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 3: Collapsible Interactive Gantt */}
            <GanttTimeline
              issues={snapshot.issues}
              collapsed={collapsed.gantt}
              onToggleCollapse={() => toggleSection('gantt')}
              waveFilter={waveFilter}
              setWaveFilter={setWaveFilter}
              rgbFilter={rgbFilter}
              setRgbFilter={setRgbFilter}
              onlyGates={onlyGates}
              setOnlyGates={setOnlyGates}
              activeGateFilter={activeGateFilter}
              onClearGateFilter={() => setActiveGateFilter(null)}
              selectedIdx={selectedIdx}
              setSelectedIdx={setSelectedIdx}
              openSelectedTrigger={openSelectedTrigger}
            />

            {/* Section 4: Collapsible Standup Triage & Sync Diff */}
            <section className="aether-card rounded-2xl p-5 sm:p-6">
              <button
                onClick={() => toggleSection('triage')}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  {collapsed.triage ? <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />}
                  <AlertTriangle className="w-4 h-4 text-[var(--status-red)]" />
                  <h2 className="font-serif-display text-xl font-semibold">
                    {viewMode === 'standup' ? 'Standup Blockers & Live Sync Diff' : 'Executive Risk Register & Sync Parity'}
                  </h2>
                  <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded aether-subtle text-[var(--ink-muted)]">4</kbd>
                </div>
                <span className="text-xs text-[var(--ink-muted)]">
                  {redIssues.length} Red Flagged &bull; {syncDiff?.missing_not_done_for_planner.length ?? 0} Missing in Planner
                </span>
              </button>

              {!collapsed.triage && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4 pt-4 border-t border-[var(--border-hairline)]">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-3">
                      Red Risks &amp; Overdue Blockers ({redIssues.length})
                    </h3>
                    <div className="max-h-[240px] overflow-y-auto divide-y divide-[var(--border-hairline)]">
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

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-3">
                      Live Sync Diff Inspector
                    </h3>
                    <div className="space-y-2.5 text-xs">
                      <div className="p-3 rounded-xl aether-subtle flex items-center justify-between">
                        <span>Not-Done Jira Tasks Missing in Teams Planner</span>
                        <span className="font-mono font-bold text-sm">
                          {syncDiff?.missing_not_done_for_planner.length ?? 0}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl aether-subtle flex items-center justify-between">
                        <span>Active Teams Planner Tasks Tracked</span>
                        <span className="font-mono font-bold text-sm">{syncDiff?.planner_tasks_active ?? 0}</span>
                      </div>
                      <div className="p-3 rounded-xl aether-subtle flex items-center justify-between">
                        <span>Jira Dependency Link Conflicts (Red Links)</span>
                        <span className="font-mono font-bold text-sm text-[var(--status-green)]">
                          {syncDiff?.red_links_count ?? 0}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Section 5: Collapsible Ownership Matrix */}
            <section className="aether-card rounded-2xl p-5 sm:p-6">
              <button
                onClick={() => toggleSection('owners')}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  {collapsed.owners ? <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />}
                  <Users className="w-4 h-4 text-[var(--ink-muted)]" />
                  <h2 className="font-serif-display text-xl font-semibold">Ownership &amp; Accountability Matrix</h2>
                  <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded aether-subtle text-[var(--ink-muted)]">5</kbd>
                </div>
                <span className="text-xs text-[var(--ink-muted)]">{snapshot.owners.length} Owners &bull; AssignedTo ↔ M365 AAD</span>
              </button>

              {!collapsed.owners && (
                <div className="overflow-x-auto mt-4 pt-4 border-t border-[var(--border-hairline)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                        <th className="pb-2.5 font-medium">Owner</th>
                        <th className="pb-2.5 font-medium">Role / Domain</th>
                        <th className="pb-2.5 font-medium text-center">Total</th>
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
              )}
            </section>
          </>
        ) : null}
      </main>

      {/* Sticky Minimalist Keyboard Shortcut Status Bar (Work Log Post Generator Style) */}
      <footer className="aether-card fixed bottom-0 left-0 right-0 z-30 border-x-0 border-b-0 h-11 px-4 sm:px-6 flex items-center justify-between text-[11px] font-mono text-[var(--ink-muted)]">
        <div className="flex items-center gap-4 overflow-x-auto whitespace-nowrap">
          <span><kbd className="px-1.5 py-0.5 rounded aether-subtle font-bold">J/K</kbd> Task</span>
          <span><kbd className="px-1.5 py-0.5 rounded aether-subtle font-bold">Enter</kbd> Inspect</span>
          <span><kbd className="px-1.5 py-0.5 rounded aether-subtle font-bold">1-5</kbd> Sections</span>
          <span><kbd className="px-1.5 py-0.5 rounded aether-subtle font-bold">C/E</kbd> Collapse/Expand</span>
          <span><kbd className="px-1.5 py-0.5 rounded aether-subtle font-bold">W/F/G</kbd> Filter</span>
          <span><kbd className="px-1.5 py-0.5 rounded aether-subtle font-bold">T</kbd> Theme</span>
          <span><kbd className="px-1.5 py-0.5 rounded aether-subtle font-bold">?</kbd> Shortcuts</span>
        </div>
        <span className="hidden md:inline text-[10px]">Phase 2 Queued: SharePoint Work Tracker</span>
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

      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
