import React from 'react';
import { ExternalLink, Flag } from 'lucide-react';
import { IssueItem } from '../types';
import { formatDateDMY } from '../utils/formatDate';
import { ColumnDef, SortableFilterTable } from './SortableFilterTable';

const JIRA_BROWSE = 'https://aether-semiconductors.atlassian.net/browse/';

interface IssueTableProps {
  issues: IssueItem[];
  emptyMessage?: string;
}

export const ISSUE_TABLE_COLUMNS: ColumnDef<IssueItem>[] = [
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

export const IssueTable: React.FC<IssueTableProps> = ({
  issues,
  emptyMessage = 'No matching tasks.',
}) => (
  <SortableFilterTable
    rows={issues}
    columns={ISSUE_TABLE_COLUMNS}
    rowKey={(r) => r.key}
    defaultSortKey="start_date"
    defaultSortDir="asc"
    emptyMessage={emptyMessage}
  />
);
