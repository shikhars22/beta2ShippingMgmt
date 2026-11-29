import React, { useState } from 'react';
import { Copy, Check, Download, FileText, X } from 'lucide-react';
import { ViewMode } from '../types';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  viewMode: ViewMode;
}

export const ReportModal: React.FC<ReportModalProps> = ({ open, onClose, projectId, viewMode }) => {
  const [markdown, setMarkdown] = useState<string>('');
  const [filename, setFilename] = useState<string>('Report.md');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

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

  React.useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch(`/api/projects/${projectId}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audience: viewMode, format: 'markdown' }),
    })
      .then((r) => r.json())
      .then((d) => {
        setMarkdown(d.content || '');
        setFilename(d.filename || 'Report.md');
      })
      .finally(() => setLoading(false));
  }, [open, projectId, viewMode]);

  if (!open) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadMd = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadDocx = async () => {
    const res = await fetch(`/api/projects/${projectId}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audience: viewMode, format: 'docx' }),
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.replace('.md', '.docx');
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="aether-card w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="prism-hairline" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[var(--ink-muted)]" />
            <h3 className="font-serif-display text-xl font-semibold">Executive &amp; Standup Report Studio</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--ink-muted)]">Compiling cached project report...</div>
          ) : (
            <pre className="whitespace-pre-wrap font-mono text-xs p-4 rounded-xl aether-subtle leading-relaxed">
              {markdown}
            </pre>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[var(--ink-muted)]">Generated from local cache (0 LLM tokens used)</span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg aether-subtle text-xs font-medium hover:opacity-80"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Brief'}
            </button>
            <button
              onClick={handleDownloadMd}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg aether-subtle text-xs font-medium hover:opacity-80"
            >
              <Download className="w-3.5 h-3.5" />
              Export .MD
            </button>
            <button
              onClick={handleDownloadDocx}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--canvas)] text-xs font-medium hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" />
              Export Word (.DOCX)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
