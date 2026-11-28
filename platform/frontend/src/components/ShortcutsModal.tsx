import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { HelpCircle, X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { label: 'Next / Previous Task in Timeline', keys: ['J', 'K'] },
  { label: 'Inspect Selected Task (Drawer)', keys: ['Enter'] },
  { label: 'Close Modal / Drawer', keys: ['Esc'] },
  { label: 'Toggle Section 1–5 (KPIs, Gates, Gantt, Triage, Owners)', keys: ['1', '5'] },
  { label: 'Collapse All / Expand All Sections', keys: ['C', 'E'] },
  { label: 'Toggle Standup / Owner View', keys: ['V'] },
  { label: 'Toggle Light / Dark Theme', keys: ['T'] },
  { label: 'Cycle Health Filter (All / R / G / B)', keys: ['F'] },
  { label: 'Cycle Wave Filter (All / W1 / W2)', keys: ['W'] },
  { label: 'Toggle Gates Only Filter', keys: ['G'] },
  { label: 'Refresh Cache from Jira & Planner', keys: ['R'] },
  { label: 'Open Executive Report Studio', keys: ['P'] },
  { label: 'Show / Hide Keyboard Shortcuts', keys: ['?'] },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-xs"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          onClick={(e) => e.stopPropagation()}
          className="aether-card w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        >
          <div className="prism-hairline" />
          <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2.5">
              <HelpCircle className="w-5 h-5 text-[var(--status-blue)]" />
              <h3 className="font-serif-display text-xl font-semibold">Keyboard Command Palette</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)]"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-2 text-xs font-mono overflow-y-auto">
            {SHORTCUTS.map((sc) => (
              <div key={sc.label} className="flex items-center justify-between py-2 px-3 rounded-xl aether-subtle">
                <span className="font-sans text-[var(--ink-muted)]">{sc.label}</span>
                <span className="flex items-center gap-1">
                  {sc.keys.map((k, idx) => (
                    <React.Fragment key={k}>
                      {idx > 0 && <span className="text-[var(--ink-muted)]">/</span>}
                      <kbd className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border-hairline)] font-bold">
                        {k}
                      </kbd>
                    </React.Fragment>
                  ))}
                </span>
              </div>
            ))}
          </div>

          <div className="px-6 py-3.5 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>
              Press <kbd className="px-1.5 py-0.5 rounded aether-subtle font-bold">Esc</kbd> or{' '}
              <kbd className="px-1.5 py-0.5 rounded aether-subtle font-bold">Enter</kbd> to close
            </span>
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
