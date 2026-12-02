import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  HelpCircle,
  Layers,
  Maximize2,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { AetherLogo } from './components/AetherLogo';
import { GanttTimeline } from './components/GanttTimeline';
import { GateDetailModal } from './components/GateDetailModal';
import { IssueTable } from './components/IssueTable';
import { ProjectDropdown } from './components/ProjectDropdown';
import { RebuildConfirmModal } from './components/RebuildConfirmModal';
import { ReportModal } from './components/ReportModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { ColumnDef, SortableFilterTable } from './components/SortableFilterTable';
import { SyncConfirmModal, SyncDirection } from './components/SyncConfirmModal';
import { GateItem, IssueItem, OwnerStat, ProjectSnapshot, ProjectSummary, SyncDiff, ViewMode } from './types';
import { formatDateDMY } from './utils/formatDate';

type SectionKey = 'kpis' | 'gates' | 'gantt' | 'triage' | 'owners';
const JIRA_BROWSE = 'https://aether-semiconductors.atlassian.net/browse/';

const STAGE_GROUP_STYLES: Record<string, { label: string; tint: string }> = {
  'Gate 1: Design Freeze': {
    label: 'Engineering Readiness',
    tint: 'bg-indigo-500/[0.04] dark:bg-indigo-400/[0.06] border-indigo-500/20 dark:border-indigo-400/25',
  },
  'Gate 2: PO Freeze': {
    label: 'Procurement & POs',
    tint: 'bg-amber-500/[0.04] dark:bg-amber-400/[0.06] border-amber-500/20 dark:border-amber-400/25',
  },
  'Gate 3: Cleanroom ISO': {
    label: 'Facility & Cleanroom',
    tint: 'bg-teal-500/[0.04] dark:bg-teal-400/[0.06] border-teal-500/20 dark:border-teal-400/25',
  },
  'Gate 4: Staging & IQC': {
    label: 'Staging & Inward QC',
    tint: 'bg-sky-500/[0.04] dark:bg-sky-400/[0.06] border-sky-500/20 dark:border-sky-400/25',
  },
  'Gate 5: Cleanliness': {
    label: 'Ultrasonic Cleaning',
    tint: 'bg-emerald-500/[0.04] dark:bg-emerald-400/[0.06] border-emerald-500/20 dark:border-emerald-400/25',
  },
  'Gate 6: Pre-Shipment Inspection (PSI) & Packing': {
    label: 'Packaging & PSI',
    tint: 'bg-violet-500/[0.04] dark:bg-violet-400/[0.06] border-violet-500/20 dark:border-violet-400/25',
  },
  'Shipping Release': {
    label: 'Dispatch & Closeout',
    tint: 'bg-rose-500/[0.04] dark:bg-rose-400/[0.06] border-rose-500/20 dark:border-rose-400/25',
  },
};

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

  const [reportOpen, setReportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [selectedGateModal, setSelectedGateModal] = useState<GateItem | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [rebuildConfirmOpen, setRebuildConfirmOpen] = useState(false);
  const [ownerTasksModal, setOwnerTasksModal] = useState<{ title: string; issues: IssueItem[] } | null>(null);
  const [selectedPlannerIds, setSelectedPlannerIds] = useState<Set<string>>(new Set());
  const [selectedJiraKeys, setSelectedJiraKeys] = useState<Set<string>>(new Set());

  const [collapsed, setCollapsed] = useState<Record<SectionKey, boolean>>({
    kpis: false,
    gates: false,
    gantt: false,
    triage: false,
    owners: false,
  });

  const [waveFilter, setWaveFilter] = useState<string>('ALL');
  const [rgbFilter, setRgbFilter] = useState<string>('ALL');
  const [onlyGates, setOnlyGates] = useState<boolean>(false);
  const [activeGateFilter, setActiveGateFilter] = useState<{ key: string; label: string; feederKeys: string[] } | null>(null);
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

  const handleSwitchViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    setOnlyGates(mode === 'owner');
  };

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

  const handleRefreshCache = useCallback(async (full = false) => {
    setSyncingAction(full ? 'rebuild' : 'refresh');
    try {
      const res = await fetch(`/api/projects/${activeProjectId}/refresh?full=${full}`, { method: 'POST' });
      if (res.ok) {
        const snap = await res.json();
        setSnapshot(snap);
        const diffRes = await fetch(`/api/projects/${activeProjectId}/sync-diff`);
        if (diffRes.ok) setSyncDiff(await diffRes.json());
        showToast(full ? 'Full cache rebuilt from Jira & Teams Planner.' : 'Delta cache refreshed.');
      }
    } finally {
      setSyncingAction(null);
    }
  }, [activeProjectId, showToast]);

  const handleCreateSelectedInJira = async () => {
    const ids = Array.from(selectedPlannerIds);
    if (ids.length === 0) return;
    setSyncingAction('create-jira');
    try {
      const res = await fetch(`/api/projects/${activeProjectId}/create-jira-from-planner`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planner_task_ids: ids }),
      });
      const data = await res.json();
      if (res.ok && data.snapshot) {
        setSnapshot(data.snapshot);
        setSelectedPlannerIds(new Set());
        const diffRes = await fetch(`/api/projects/${activeProjectId}/sync-diff`);
        if (diffRes.ok) setSyncDiff(await diffRes.json());
        showToast(`Created ${data.created?.length ?? ids.length} issue(s) in Jira and refreshed cache.`);
      } else {
        showToast(data.detail || 'Failed to create tasks in Jira');
      }
    } finally {
      setSyncingAction(null);
    }
  };

  const handleCreateSelectedInPlanner = async () => {
    const keys = Array.from(selectedJiraKeys);
    if (keys.length === 0) return;
    setSyncingAction('create-planner');
    try {
      const res = await fetch(`/api/projects/${activeProjectId}/create-planner-from-jira`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jira_keys: keys }),
      });
      const data = await res.json();
      if (res.ok && data.snapshot) {
        setSnapshot(data.snapshot);
        setSelectedJiraKeys(new Set());
        const diffRes = await fetch(`/api/projects/${activeProjectId}/sync-diff`);
        if (diffRes.ok) setSyncDiff(await diffRes.json());
        showToast(`Created ${data.created?.length ?? keys.length} task(s) in Planner and refreshed cache.`);
      } else {
        showToast(data.detail || 'Failed to create tasks in Planner');
      }
    } finally {
      setSyncingAction(null);
    }
  };

  const executeSync = async (
    direction: SyncDirection,
    properties: string[],
    plannerDateTarget: 'jira' | 'planner' = 'planner'
  ) => {
    setSyncingAction('sync');
    try {
      const res = await fetch(`/api/projects/${activeProjectId}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          direction,
          properties,
          planner_to_jira_date_target: plannerDateTarget,
        }),
      });
      const data = await res.json();
      if (res.ok && data.snapshot) {
        setSnapshot(data.snapshot);
        const diffRes = await fetch(`/api/projects/${activeProjectId}/sync-diff`);
        if (diffRes.ok) setSyncDiff(await diffRes.json());
        const pDups = data.snapshot.duplicates?.planner?.length ?? 0;
        const jDups = data.snapshot.duplicates?.jira?.length ?? 0;
        if (pDups > 0 || jDups > 0) {
          showToast(`Sync complete — Warning: ${pDups} Planner & ${jDups} Jira duplicate group(s) detected.`);
        } else {
          showToast('Synchronization completed successfully (0 duplicates).');
        }
      } else {
        showToast(data.detail || 'Sync failed');
      }
    } finally {
      setSyncingAction(null);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (shortcutsOpen) { setShortcutsOpen(false); e.preventDefault(); return; }
        if (reportOpen) { setReportOpen(false); e.preventDefault(); return; }
        if (selectedGateModal) { setSelectedGateModal(null); e.preventDefault(); return; }
        if (syncModalOpen) { setSyncModalOpen(false); e.preventDefault(); return; }
        if (rebuildConfirmOpen) { setRebuildConfirmOpen(false); e.preventDefault(); return; }
        if (ownerTasksModal) { setOwnerTasksModal(null); e.preventDefault(); return; }
      }

      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        setDarkMode((d) => !d);
        return;
      }

      if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleRefreshCache();
        return;
      }

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (shortcutsOpen || reportOpen || selectedGateModal || syncModalOpen || rebuildConfirmOpen || ownerTasksModal) return;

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
        case 'l':
          setCollapsed({ kpis: true, gates: true, gantt: true, triage: true, owners: true });
          showToast('Collapsed all sections (Press E to expand)');
          break;
        case 'e':
          setCollapsed({ kpis: false, gates: false, gantt: false, triage: false, owners: false });
          showToast('Expanded all sections');
          break;
        case 'v':
          setViewMode((v) => {
            const next = v === 'standup' ? 'owner' : 'standup';
            setOnlyGates(next === 'owner');
            return next;
          });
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
        case 's':
          e.preventDefault();
          setSyncModalOpen(true);
          handleRefreshCache(false);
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
  }, [shortcutsOpen, reportOpen, selectedGateModal, syncModalOpen, rebuildConfirmOpen, ownerTasksModal, handleRefreshCache, showToast]);

  const groupedGates = useMemo(() => {
    const groups: Array<{ stage: string; items: GateItem[] }> = [];
    const idxMap: Record<string, number> = {};
    (snapshot?.gates || []).forEach((g) => {
      if (idxMap[g.stage] === undefined) {
        idxMap[g.stage] = groups.length;
        groups.push({ stage: g.stage, items: [g] });
      } else {
        groups[idxMap[g.stage]].items.push(g);
      }
    });
    return groups;
  }, [snapshot?.gates]);

  const openOwnerTasks = (ownerName: string, kind: 'total' | 'done' | 'wave1' | 'wave2' | 'overdue') => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const base = (snapshot?.issues || []).filter(
      (i) => i.issuetype !== 'Sub-task' && i.owner_name === ownerName
    );
    const filtered = base.filter((i) => {
      if (kind === 'done') return i.status === 'Done';
      if (kind === 'wave1') return i.wave === 'Wave 1';
      if (kind === 'wave2') return i.wave === 'Wave 2';
      if (kind === 'overdue') return i.status !== 'Done' && !!i.due_date && i.due_date < todayIso;
      return true;
    });
    const labels: Record<typeof kind, string> = {
      total: 'All Assigned Tasks',
      done: 'Completed Tasks',
      wave1: 'Wave 1 Tasks',
      wave2: 'Wave 2 Tasks',
      overdue: 'Overdue Tasks',
    };
    setOwnerTasksModal({ title: `${ownerName} — ${labels[kind]} (${filtered.length})`, issues: filtered });
  };

  const ownerColumns: ColumnDef<OwnerStat>[] = [
    { key: 'name', label: 'Owner', getValue: (o) => o.name, render: (o) => <span className="font-semibold">{o.name}</span> },
    { key: 'role', label: 'Role / Domain', getValue: (o) => o.role, render: (o) => <span className="text-[var(--ink-muted)]">{o.role}</span> },
    {
      key: 'total',
      label: 'Total',
      align: 'center',
      getValue: (o) => o.total,
      render: (o) => (
        <button type="button" onClick={() => openOwnerTasks(o.name, 'total')} className="font-mono hover:underline hover:text-[var(--status-blue)] cursor-pointer px-1.5 py-0.5 rounded hover:bg-[var(--surface-subtle)]">
          {o.total}
        </button>
      ),
    },
    {
      key: 'done',
      label: 'Done',
      align: 'center',
      getValue: (o) => o.done,
      render: (o) => (
        <button type="button" onClick={() => openOwnerTasks(o.name, 'done')} className="font-mono text-[var(--status-blue)] hover:underline cursor-pointer px-1.5 py-0.5 rounded hover:bg-[var(--surface-subtle)]">
          {o.done}
        </button>
      ),
    },
    {
      key: 'wave1',
      label: 'Wave 1',
      align: 'center',
      getValue: (o) => o.wave1,
      render: (o) => (
        <button type="button" onClick={() => openOwnerTasks(o.name, 'wave1')} className="font-mono hover:underline hover:text-[var(--status-blue)] cursor-pointer px-1.5 py-0.5 rounded hover:bg-[var(--surface-subtle)]">
          {o.wave1}
        </button>
      ),
    },
    {
      key: 'wave2',
      label: 'Wave 2',
      align: 'center',
      getValue: (o) => o.wave2,
      render: (o) => (
        <button type="button" onClick={() => openOwnerTasks(o.name, 'wave2')} className="font-mono hover:underline hover:text-[var(--status-blue)] cursor-pointer px-1.5 py-0.5 rounded hover:bg-[var(--surface-subtle)]">
          {o.wave2}
        </button>
      ),
    },
    {
      key: 'overdue',
      label: 'Overdue',
      align: 'center',
      getValue: (o) => o.overdue,
      render: (o) => (
        <button
          type="button"
          onClick={() => openOwnerTasks(o.name, 'overdue')}
          className={`font-mono hover:underline cursor-pointer px-1.5 py-0.5 rounded hover:bg-[var(--surface-subtle)] ${o.overdue > 0 ? 'text-[var(--status-red)] font-bold' : 'text-[var(--status-green)]'}`}
        >
          {o.overdue}
        </button>
      ),
    },
  ];

  const m = snapshot?.metrics;
  const doneCount = m?.status_counts?.['Done'] || 0;
  const completionPct = m?.total_issues ? Math.round((doneCount / m.total_issues) * 100) : 0;
  const redIssues =
    snapshot?.issues.filter((i) => i.rgb === 'red' && i.issuetype !== 'Epic' && i.issuetype !== 'Sub-task') || [];

  return (
    <div className="min-h-screen flex flex-col pb-12">
      <div className="prism-hairline w-full sticky top-0 z-40" />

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

            <ProjectDropdown
              projects={projects}
              activeProjectId={activeProjectId}
              onSelect={(pid) => {
                setActiveProjectId(pid);
                setActiveGateFilter(null);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-0.5 rounded-xl aether-subtle text-xs">
              <button
                onClick={() => handleSwitchViewMode('standup')}
                className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${viewMode === 'standup' ? 'bg-[var(--ink)] text-[var(--canvas)]' : 'text-[var(--ink-muted)]'
                  }`}
              >
                Standup
              </button>
              <button
                onClick={() => handleSwitchViewMode('owner')}
                className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${viewMode === 'owner' ? 'bg-[var(--ink)] text-[var(--canvas)]' : 'text-[var(--ink-muted)]'
                  }`}
              >
                Owner View
              </button>
            </div>

            <button
              onClick={() => handleRefreshCache(false)}
              disabled={syncingAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl aether-subtle text-xs font-medium hover:opacity-80 disabled:opacity-50 cursor-pointer"
              title="Delta Refresh cache (Shortcut: R)"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAction === 'refresh' ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              onClick={() => setRebuildConfirmOpen(true)}
              disabled={syncingAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl aether-subtle text-xs font-medium hover:opacity-80 disabled:opacity-50 cursor-pointer"
              title="Rebuild Full Cache from Jira & Planner"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAction === 'rebuild' ? 'animate-spin' : ''}`} />
              {syncingAction === 'rebuild' ? 'Rebuilding...' : 'Rebuild'}
            </button>

            <button
              onClick={() => {
                setSyncModalOpen(true);
                handleRefreshCache(false);
              }}
              disabled={syncingAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl aether-subtle text-xs font-medium hover:opacity-80 disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {syncingAction === 'sync' ? 'Syncing...' : 'Sync'}
            </button>

            <button
              onClick={() => setReportOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--ink)] text-[var(--canvas)] text-xs font-medium hover:opacity-90 cursor-pointer"
              title="Generate Report (Shortcut: P)"
            >
              <FileText className="w-3.5 h-3.5" />
              Report (P)
            </button>

            <button
              onClick={() => setShortcutsOpen(true)}
              className="p-2 rounded-xl aether-subtle hover:opacity-80 transition cursor-pointer"
              title="Keyboard Shortcuts (Shortcut: ?)"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-xl aether-subtle hover:opacity-80 transition cursor-pointer"
              title="Toggle Theme (Shortcut: T)"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-16 right-5 z-50 px-4 py-2.5 rounded-xl bg-[var(--ink)] text-[var(--canvas)] text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {loading && !snapshot ? (
          <div className="py-24 text-center text-sm text-[var(--ink-muted)]">Loading cached project intelligence...</div>
        ) : snapshot ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
              <span>
                Mode: <strong className="text-[var(--ink)]">{viewMode === 'owner' ? 'Company Owner / Executive Presentation' : 'Daily Standup Triage'}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Cached Snapshot: {formatDateDMY(snapshot.synced_at)} &bull; 0 LLM tokens used
              </span>
            </div>

            {/* Section 1: Executive Health KPIs */}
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
                      <span className="font-serif-display text-2xl font-bold">{formatDateDMY(snapshot.wave_targets?.wave1_release)}</span>
                      <span className="text-xs text-[var(--ink-muted)]">Wave 1</span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)] mt-1">
                      Wave 2 Final: <strong className="text-[var(--ink)]">{formatDateDMY(snapshot.wave_targets?.wave2_release)}</strong>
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
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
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
                    <p className="text-[10px] text-[var(--ink-muted)] mt-2 leading-snug">
                      <strong className="text-[var(--status-red)]">Red:</strong> Overdue/Conflict &bull;{' '}
                      <strong className="text-[var(--status-green)]">Green:</strong> Active &bull;{' '}
                      <strong className="text-[var(--status-blue)]">Blue:</strong> Done/Future
                    </p>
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

            {/* Section 2: Grouped Stage-Gate Governance */}
            <section className="aether-card rounded-2xl p-5 sm:p-6">
              <button
                onClick={() => toggleSection('gates')}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  {collapsed.gates ? <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />}
                  <Layers className="w-4 h-4 text-[var(--ink-muted)]" />
                  <h2 className="font-serif-display text-xl font-semibold">
                    Stage-Gate Governance by Domain (Gates 1–6)
                  </h2>
                  <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded aether-subtle text-[var(--ink-muted)]">2</kbd>
                </div>
                <span className="text-xs text-[var(--ink-muted)]">
                  Click any gate to inspect blocking tasks &amp; checklists
                </span>
              </button>

              {!collapsed.gates && (() => {
                const totalGateFeeders = (snapshot?.gates || []).reduce((acc, g) => acc + (g.total_feeders || 0), 0);
                const doneGateFeeders = (snapshot?.gates || []).reduce((acc, g) => acc + (g.done_feeders || 0), 0);
                const overallGatePct = totalGateFeeders ? Math.round((doneGateFeeders / totalGateFeeders) * 100) : 0;
                return (
                <div className="mt-4 pt-4 border-t border-[var(--border-hairline)] space-y-4">
                  <div className="p-3 rounded-xl aether-subtle">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold">Overall Gate Readiness ({doneGateFeeders}/{totalGateFeeders} Feeders)</span>
                      <span className="font-mono font-bold">{overallGatePct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--surface-card)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--status-green)] transition-all"
                        style={{ width: `${overallGatePct}%` }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {groupedGates.map((grp) => {
                    const style = STAGE_GROUP_STYLES[grp.stage] || { label: grp.stage, tint: 'aether-subtle' };
                    const avgPct = Math.round(
                      grp.items.reduce((acc, item) => acc + (item.progress_pct || 0), 0) / (grp.items.length || 1)
                    );

                    return (
                      <div key={grp.stage} className={`rounded-2xl border p-4 flex flex-col gap-3 transition ${style.tint}`}>
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] block">
                              {style.label}
                            </span>
                            <h3 className="font-serif-display text-base font-bold leading-snug">{grp.stage}</h3>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[var(--surface)] border border-[var(--border-hairline)]">
                            {avgPct}%
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {grp.items.map((g) => {
                            const isActive = activeGateFilter?.key === g.key;
                            return (
                              <div
                                key={g.key}
                                onClick={() => setSelectedGateModal(g)}
                                className={`p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] cursor-pointer transition ${isActive ? 'ring-2 ring-[var(--status-blue)]' : 'hover:opacity-90'
                                  }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-[var(--ink)] text-[var(--canvas)]">
                                    {g.gate_code || g.key}
                                  </span>
                                  <a
                                    href={`${JIRA_BROWSE}${g.key}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-[var(--status-blue)] hover:underline"
                                  >
                                    {g.key}
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                  <Maximize2 className="w-3 h-3 text-[var(--ink-muted)]" />
                                </div>

                                <div className="mt-2.5">
                                  <div className="flex items-center justify-between text-[10px] mb-1 text-[var(--ink-muted)]">
                                    <span>{g.done_feeders}/{g.total_feeders} Feeders</span>
                                    <span className="font-mono font-bold text-[var(--ink)]">{g.progress_pct}%</span>
                                  </div>
                                  <div className="w-full h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${g.progress_pct === 100
                                        ? 'bg-[var(--status-blue)]'
                                        : g.rgb === 'red'
                                          ? 'bg-[var(--status-red)]'
                                          : 'bg-[var(--status-green)]'
                                        }`}
                                      style={{ width: `${g.progress_pct}%` }}
                                    />
                                  </div>
                                </div>

                                <div className="mt-2 pt-1.5 border-t border-[var(--border-hairline)] flex items-center justify-between text-[10px] text-[var(--ink-muted)]">
                                  <span>{formatDateDMY(g.target_date)}</span>
                                  <span>{g.checklist_done ?? 0}/{g.checklist_total ?? 0} Checks</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  </div>
                </div>
                );
              })()}
            </section>

            {/* Section 3: Collapsible Interactive Gantt */}
            <GanttTimeline
              issues={snapshot.issues}
              projectPhases={snapshot.project_phases}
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

            {/* Section 4: Standup Triage vs. Owner Executive Risk Register */}
            <section className="aether-card rounded-2xl p-5 sm:p-6">
              <button
                onClick={() => toggleSection('triage')}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  {collapsed.triage ? <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />}
                  <AlertTriangle className="w-4 h-4 text-[var(--status-red)]" />
                  <h2 className="font-serif-display text-xl font-semibold">
                    {viewMode === 'standup' ? 'Standup Blockers & Live Sync Diff' : 'Executive Risk Register'}
                  </h2>
                  <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded aether-subtle text-[var(--ink-muted)]">4</kbd>
                </div>
                <span className="text-xs text-[var(--ink-muted)]">
                  {redIssues.length} Red Flagged
                  {viewMode === 'standup' && ` • ${syncDiff?.missing_not_done_for_planner.length ?? 0} Missing in Planner`}
                </span>
              </button>

              {!collapsed.triage && (
                <div className={`grid grid-cols-1 ${viewMode === 'standup' ? 'lg:grid-cols-2' : ''} gap-6 mt-4 pt-4 border-t border-[var(--border-hairline)]`}>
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
                              <a
                                href={`${JIRA_BROWSE}${ri.key}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-mono font-bold text-[var(--status-red)] hover:underline"
                              >
                                {ri.key}
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>{' '}
                              <span className="font-medium">{ri.summary}</span>
                              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                                Owner: {ri.owner_name} &bull; Status: {ri.status}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-[var(--ink-muted)]">
                              Due: {formatDateDMY(ri.due_date)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {viewMode === 'standup' && (
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-3">
                        Live Sync Diff Inspector
                      </h3>
                      <div className="space-y-2.5 text-xs">
                        <div className="p-3 rounded-xl aether-subtle flex items-center justify-between">
                          <span>Not-Done Jira Tasks Missing in Teams Planner</span>
                          <span
                            className={`font-mono font-bold text-sm ${
                              (syncDiff?.missing_not_done_for_planner.length ?? 0) > 0
                                ? 'text-[var(--status-red)]'
                                : 'text-[var(--status-green)]'
                            }`}
                          >
                            {syncDiff?.missing_not_done_for_planner.length ?? 0}
                          </span>
                        </div>
                        {(syncDiff?.missing_not_done_for_planner.length ?? 0) > 0 && (() => {
                          const missingJira = syncDiff?.missing_not_done_for_planner || [];
                          const allSel = missingJira.length > 0 && missingJira.every((j) => selectedJiraKeys.has(j.key));
                          const someSel = missingJira.some((j) => selectedJiraKeys.has(j.key)) && !allSel;
                          return (
                            <div className="p-3 rounded-xl aether-subtle space-y-2 text-[11px]">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-hairline)]">
                                <label className="inline-flex items-center gap-2 font-semibold text-[var(--ink-muted)] uppercase tracking-wider text-[10px] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={allSel}
                                    ref={(el) => {
                                      if (el) el.indeterminate = someSel;
                                    }}
                                    onChange={() => {
                                      if (allSel) setSelectedJiraKeys(new Set());
                                      else setSelectedJiraKeys(new Set(missingJira.map((j) => j.key)));
                                    }}
                                    className="rounded accent-[var(--status-blue)]"
                                  />
                                  <span>
                                    {allSel ? 'Deselect All' : 'Select All'} ({selectedJiraKeys.size}/{missingJira.length})
                                  </span>
                                </label>
                                <button
                                  type="button"
                                  disabled={selectedJiraKeys.size === 0 || syncingAction !== null}
                                  onClick={handleCreateSelectedInPlanner}
                                  className="px-2.5 py-1 rounded-lg bg-[var(--ink)] text-[var(--canvas)] text-[10px] font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                                >
                                  {syncingAction === 'create-planner'
                                    ? 'Creating...'
                                    : `Push Selected to Planner (${selectedJiraKeys.size})`}
                                </button>
                              </div>
                              <div className="space-y-1 max-h-44 overflow-y-auto">
                                {missingJira.map((ji) => {
                                  const checked = selectedJiraKeys.has(ji.key);
                                  return (
                                    <label
                                      key={ji.key}
                                      className="flex items-center justify-between gap-2 py-0.5 px-1 rounded hover:bg-[var(--surface)]/60 cursor-pointer"
                                    >
                                      <span className="flex items-center gap-2 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => {
                                            setSelectedJiraKeys((prev) => {
                                              const next = new Set(prev);
                                              if (next.has(ji.key)) next.delete(ji.key);
                                              else next.add(ji.key);
                                              return next;
                                            });
                                          }}
                                          className="rounded shrink-0 accent-[var(--status-blue)]"
                                        />
                                        <span className="font-mono text-[10px] font-semibold text-[var(--status-blue)] shrink-0">
                                          {ji.key}
                                        </span>
                                        <span className="truncate">{ji.summary}</span>
                                      </span>
                                      <span className="font-mono text-[10px] text-[var(--ink-muted)] shrink-0">
                                        {ji.status}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                        <div className="p-3 rounded-xl aether-subtle flex items-center justify-between">
                          <span>Planner Tasks Missing in Jira</span>
                          <span
                            className={`font-mono font-bold text-sm ${
                              (syncDiff?.planner_missing_in_jira?.length ?? 0) > 0
                                ? 'text-[var(--status-red)]'
                                : 'text-[var(--status-green)]'
                            }`}
                          >
                            {syncDiff?.planner_missing_in_jira?.length ?? 0}
                          </span>
                        </div>
                        {(syncDiff?.planner_missing_in_jira?.length ?? 0) > 0 && (() => {
                          const missingList = syncDiff?.planner_missing_in_jira || [];
                          const allSelected = missingList.length > 0 && missingList.every((p) => selectedPlannerIds.has(p.id));
                          const someSelected = missingList.some((p) => selectedPlannerIds.has(p.id)) && !allSelected;
                          return (
                            <div className="p-3 rounded-xl aether-subtle space-y-2 text-[11px]">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-hairline)]">
                                <label className="inline-flex items-center gap-2 font-semibold text-[var(--ink-muted)] uppercase tracking-wider text-[10px] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={allSelected}
                                    ref={(el) => {
                                      if (el) el.indeterminate = someSelected;
                                    }}
                                    onChange={() => {
                                      if (allSelected) {
                                        setSelectedPlannerIds(new Set());
                                      } else {
                                        setSelectedPlannerIds(new Set(missingList.map((p) => p.id)));
                                      }
                                    }}
                                    className="rounded accent-[var(--status-blue)]"
                                  />
                                  <span>
                                    {allSelected ? 'Deselect All' : 'Select All'} ({selectedPlannerIds.size}/{missingList.length})
                                  </span>
                                </label>
                                <button
                                  type="button"
                                  disabled={selectedPlannerIds.size === 0 || syncingAction !== null}
                                  onClick={handleCreateSelectedInJira}
                                  className="px-2.5 py-1 rounded-lg bg-[var(--ink)] text-[var(--canvas)] text-[10px] font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                                >
                                  {syncingAction === 'create-jira'
                                    ? 'Creating...'
                                    : `Push Selected to Jira (${selectedPlannerIds.size})`}
                                </button>
                              </div>
                              <div className="space-y-1 max-h-44 overflow-y-auto">
                                {missingList.map((pt) => {
                                  const checked = selectedPlannerIds.has(pt.id);
                                  return (
                                    <label
                                      key={pt.id}
                                      className="flex items-center justify-between gap-2 py-0.5 px-1 rounded hover:bg-[var(--surface)]/60 cursor-pointer"
                                    >
                                      <span className="flex items-center gap-2 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => {
                                            setSelectedPlannerIds((prev) => {
                                              const next = new Set(prev);
                                              if (next.has(pt.id)) next.delete(pt.id);
                                              else next.add(pt.id);
                                              return next;
                                            });
                                          }}
                                          className="rounded shrink-0 accent-[var(--status-blue)]"
                                        />
                                        <span className="truncate">{pt.title}</span>
                                      </span>
                                      <span className="font-mono text-[10px] text-[var(--ink-muted)] shrink-0">
                                        {pt.percentComplete}%
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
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
                        <div className="p-3 rounded-xl aether-subtle flex items-center justify-between">
                          <span>Duplicate Tasks in Teams Planner</span>
                          <span
                            className={`font-mono font-bold text-sm ${
                              (snapshot?.duplicates?.planner?.length ?? 0) > 0
                                ? 'text-[var(--status-red)]'
                                : 'text-[var(--status-green)]'
                            }`}
                          >
                            {snapshot?.duplicates?.planner?.length ?? 0}
                          </span>
                        </div>
                        <div className="p-3 rounded-xl aether-subtle flex items-center justify-between">
                          <span>Duplicate Issues in Jira</span>
                          <span
                            className={`font-mono font-bold text-sm ${
                              (snapshot?.duplicates?.jira?.length ?? 0) > 0
                                ? 'text-[var(--status-red)]'
                                : 'text-[var(--status-green)]'
                            }`}
                          >
                            {snapshot?.duplicates?.jira?.length ?? 0}
                          </span>
                        </div>
                        {((snapshot?.duplicates?.planner?.length ?? 0) > 0 ||
                          (snapshot?.duplicates?.jira?.length ?? 0) > 0) && (
                          <div className="p-3 rounded-xl border border-[var(--status-red)]/30 bg-[var(--status-red)]/5 space-y-1.5 max-h-48 overflow-y-auto">
                            <div className="font-semibold text-[var(--status-red)] text-[11px] uppercase tracking-wider">
                              Detected Duplicate Groups
                            </div>
                            {snapshot?.duplicates?.planner.map((d) => (
                              <div key={d.title} className="text-[11px] text-[var(--ink)]">
                                <span className="font-semibold">[Planner {d.count}x]</span> {d.title}
                              </div>
                            ))}
                            {snapshot?.duplicates?.jira.map((d) => (
                              <div key={d.summary} className="text-[11px] text-[var(--ink)]">
                                <span className="font-semibold">[Jira {d.count}x]</span> {d.summary} (
                                {d.items.map((i) => i.key).join(', ')})
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Section 5: Collapsible Ownership Matrix with Sort & Filter */}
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
                <span className="text-xs text-[var(--ink-muted)]">
                  Double-click headers to sort &bull; Funnel to filter
                </span>
              </button>

              {!collapsed.owners && (
                <div className="mt-4 pt-4 border-t border-[var(--border-hairline)]">
                  <SortableFilterTable
                    rows={snapshot.owners}
                    columns={ownerColumns}
                    rowKey={(o) => o.name}
                  />
                </div>
              )}
            </section>
          </>
        ) : null}
      </main>

      <footer className="aether-card fixed bottom-0 left-0 right-0 z-30 border-x-0 border-b-0 min-h-10 py-2 px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--ink-muted)]">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="inline-flex items-center gap-1"><kbd className="inline-flex items-center px-1.5 py-0.5 leading-none rounded aether-subtle font-bold">J/K</kbd> Task</span>
          <span className="inline-flex items-center gap-1"><kbd className="inline-flex items-center px-1.5 py-0.5 leading-none rounded aether-subtle font-bold">Enter</kbd> Inspect</span>
          <span className="inline-flex items-center gap-1"><kbd className="inline-flex items-center px-1.5 py-0.5 leading-none rounded aether-subtle font-bold">1-5</kbd> Sections</span>
          <span className="inline-flex items-center gap-1"><kbd className="inline-flex items-center px-1.5 py-0.5 leading-none rounded aether-subtle font-bold">L/E</kbd> Collapse/Expand</span>
          <span className="inline-flex items-center gap-1"><kbd className="inline-flex items-center px-1.5 py-0.5 leading-none rounded aether-subtle font-bold">W/F/G</kbd> Filter</span>
          <span className="inline-flex items-center gap-1"><kbd className="inline-flex items-center px-1.5 py-0.5 leading-none rounded aether-subtle font-bold">T</kbd> Theme</span>
          <span className="inline-flex items-center gap-1"><kbd className="inline-flex items-center px-1.5 py-0.5 leading-none rounded aether-subtle font-bold">?</kbd> Shortcuts</span>
        </div>
        <span className="hidden lg:inline text-[10px] shrink-0">Phase 2 Queued: SharePoint Work Tracker</span>
      </footer>

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} projectId={activeProjectId} viewMode={viewMode} />
      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <GateDetailModal
        gate={selectedGateModal}
        issues={snapshot?.issues || []}
        onClose={() => setSelectedGateModal(null)}
        onFilterGantt={(g) =>
          setActiveGateFilter({
            key: g.key,
            label: `Gate ${g.gate_code || g.key} (${g.wave})`,
            feederKeys: g.feeder_keys || [],
          })
        }
      />
      <SyncConfirmModal
        open={syncModalOpen}
        refreshing={syncingAction === 'refresh'}
        issues={snapshot?.issues || []}
        plannerTasks={snapshot?.planner_tasks || []}
        onClose={() => setSyncModalOpen(false)}
        onConfirm={executeSync}
      />
      <RebuildConfirmModal
        open={rebuildConfirmOpen}
        onClose={() => setRebuildConfirmOpen(false)}
        onConfirm={() => {
          showToast('Full cache rebuild started in background...');
          handleRefreshCache(true);
        }}
      />
      {ownerTasksModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setOwnerTasksModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="aether-card w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
          >
            <div className="prism-hairline" />
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
              <h3 className="font-serif-display text-xl font-semibold">{ownerTasksModal.title}</h3>
              <button
                onClick={() => setOwnerTasksModal(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <IssueTable
                issues={ownerTasksModal.issues}
                emptyMessage="No tasks match this selection."
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
