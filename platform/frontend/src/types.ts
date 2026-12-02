export type RGBColor = 'red' | 'green' | 'blue';
export type ViewMode = 'standup' | 'owner';

export interface ProjectSummary {
  id: string;
  name: string;
  code: string;
  description: string;
  synced_at: string | null;
}

export interface GateItem {
  gate_code?: string;
  stage: string;
  wave: string;
  key: string;
  summary: string;
  target_date: string | null;
  status: string;
  rgb: RGBColor;
  owner: string;
  progress_pct: number;
  total_feeders: number;
  done_feeders: number;
  in_progress_feeders: number;
  checklist_total?: number;
  checklist_done?: number;
  feeder_keys: string[];
}

export interface IssueItem {
  key: string;
  summary: string;
  status: string;
  priority?: string;
  flagged?: boolean;
  issuetype: string;
  parent_key: string | null;
  start_date: string | null;
  due_date: string | null;
  planner_start: string | null;
  planner_due: string | null;
  owner_name: string;
  owner_email: string;
  labels: string[];
  wave: string;
  is_gate: boolean;
  comments_count: number;
  comments?: string[];
  rgb: RGBColor;
  planner_task_id?: string | null;
  is_planner_checklist?: boolean;
}

export interface OwnerStat {
  name: string;
  email: string;
  aad_id: string;
  role: string;
  total: number;
  done: number;
  overdue: number;
  wave1: number;
  wave2: number;
}

export interface RedLink {
  from: string;
  to: string;
  type: string;
  pred_due: string;
  succ_start: string;
}

export interface ProjectSnapshot {
  project_id: string;
  project_name: string;
  project_code: string;
  synced_at: string;
  wave_targets: Record<string, string>;
  project_phases?: Array<{ order: number; name: string; keywords: string[] }>;
  metrics: {
    total_issues: number;
    planner_tasks_count: number;
    total_links: number;
    red_links_count: number;
    rgb_counts: Record<RGBColor, number>;
    status_counts: Record<string, number>;
  };
  red_links: RedLink[];
  gates: GateItem[];
  issues: IssueItem[];
  planner_tasks: Array<{
    id: string;
    title: string;
    start: string | null;
    due: string | null;
    percentComplete: number;
    assignees: string[];
  }>;
  owners: OwnerStat[];
  duplicates?: {
    planner: Array<{
      title: string;
      count: number;
      items: Array<{
        id: string;
        title: string;
        start: string | null;
        due: string | null;
        percentComplete: number;
        assignees: string[];
      }>;
    }>;
    jira: Array<{
      summary: string;
      count: number;
      items: Array<{
        key: string;
        summary: string;
        status: string;
        issuetype: string;
        owner_name: string;
      }>;
    }>;
  };
}

export interface SyncDiff {
  project_id: string;
  missing_not_done_for_planner: Array<{
    key: string;
    summary: string;
    owner: string;
    status: string;
  }>;
  planner_missing_in_jira?: Array<{
    id: string;
    title: string;
    percentComplete: number;
    due: string | null;
  }>;
  planner_tasks_active: number;
  red_links_count: number;
}
