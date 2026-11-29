import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw, X } from 'lucide-react';

interface RebuildConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const RebuildConfirmModal: React.FC<RebuildConfirmModalProps> = ({
  open,
  onClose,
  onConfirm,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        onConfirm();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose, onConfirm]);

  if (!open) return null;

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
          className="aether-card w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        >
          <div className="prism-hairline" />

          <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2.5">
              <RefreshCw className="w-4 h-4 text-[var(--status-blue)]" />
              <h3 className="font-serif-display text-xl font-semibold">Rebuild Full Cache?</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer"
              title="Cancel (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 text-xs text-[var(--ink-muted)] space-y-3 leading-relaxed">
            <p>
              This will clear the incremental delta marker and fetch a <strong>complete fresh snapshot</strong> of all
              issues, dependency links, and Teams Planner tasks from scratch.
            </p>
            <div className="p-3 rounded-xl aether-subtle text-[var(--ink)]">
              The rebuild runs asynchronously in the background—you can continue using the dashboard immediately.
            </div>
          </div>

          <div className="px-6 py-4 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs">
            <span className="text-[var(--ink-muted)]">
              <kbd className="px-1.5 py-0.5 rounded aether-subtle font-mono">Enter</kbd> Confirm &bull;{' '}
              <kbd className="px-1.5 py-0.5 rounded aether-subtle font-mono">Esc</kbd> Cancel
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg aether-subtle font-medium hover:opacity-80 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onClose();
                  onConfirm();
                }}
                className="px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--canvas)] font-medium hover:opacity-90 cursor-pointer"
              >
                Confirm Rebuild
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
