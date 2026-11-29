import React, { useState } from 'react';
import { X, Plus } from 'lucide-react';

interface AddProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (projectId: string) => void;
}

export const AddProjectModal: React.FC<AddProjectModalProps> = ({ open, onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [plannerPlanId, setPlannerPlanId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const id = code.trim().toLowerCase().replace(/[^a-z0-9]/g, '-');
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          name: name.trim(),
          code: code.trim().toUpperCase(),
          description: description.trim(),
          jira_project_key: code.trim().toUpperCase(),
          planner_plan_id: plannerPlanId.trim(),
          m365_group_id: groupId.trim(),
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.detail || 'Failed to add project');
      }
      onCreated(id);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error creating project');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="aether-card w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
        <div className="prism-hairline" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <h3 className="font-serif-display text-xl font-semibold">Register New Project</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-sm">
          {error && (
            <div className="p-3 rounded-lg bg-[var(--status-red-bg)] text-[var(--status-red)] border border-[var(--status-red-border)] text-xs">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[var(--ink-muted)] mb-1">Project Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alpha Chamber Rev 2"
              className="w-full px-3 py-2 rounded-lg aether-subtle outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-muted)] mb-1">Jira Project Key</label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. ACR2"
              className="w-full px-3 py-2 rounded-lg aether-subtle outline-none focus:ring-1 focus:ring-blue-500 uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-muted)] mb-1">Teams Planner Plan ID (Optional)</label>
            <input
              value={plannerPlanId}
              onChange={(e) => setPlannerPlanId(e.target.value)}
              placeholder="Z63IUv..."
              className="w-full px-3 py-2 rounded-lg aether-subtle outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-muted)] mb-1">M365 Group ID (Optional)</label>
            <input
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              placeholder="6c690939-..."
              className="w-full px-3 py-2 rounded-lg aether-subtle outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-muted)] mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 rounded-lg aether-subtle outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg aether-subtle text-xs font-medium">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--canvas)] text-xs font-medium hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {saving ? 'Registering...' : 'Add Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
