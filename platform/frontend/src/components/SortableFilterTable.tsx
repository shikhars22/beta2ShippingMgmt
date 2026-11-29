import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Filter, X } from 'lucide-react';

export type SortDir = 'asc' | 'desc' | null;

export interface ColumnDef<T> {
  key: string;
  label: string;
  align?: 'left' | 'center';
  getValue: (row: T) => string | number;
  sortValue?: (row: T) => string | number;
  render?: (row: T) => React.ReactNode;
}

interface SortableFilterTableProps<T> {
  rows: T[];
  columns: ColumnDef<T>[];
  rowKey: (row: T) => string;
  emptyMessage?: string;
  defaultSortKey?: string;
  defaultSortDir?: SortDir;
}

export function SortableFilterTable<T>({
  rows,
  columns,
  rowKey,
  emptyMessage = 'No matching rows.',
  defaultSortKey,
  defaultSortDir = 'asc',
}: SortableFilterTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey ?? null);
  const [sortDir, setSortDir] = useState<SortDir>(defaultSortKey ? defaultSortDir : null);
  const [colFilters, setColFilters] = useState<Record<string, Set<string>>>({});
  const [openFilterCol, setOpenFilterCol] = useState<string | null>(null);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number } | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenFilterCol(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openFilterCol) {
        e.preventDefault();
        e.stopPropagation();
        setOpenFilterCol(null);
      }
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [openFilterCol]);

  const uniqueValuesByCol = useMemo(() => {
    const map: Record<string, string[]> = {};
    columns.forEach((col) => {
      const vals = Array.from(new Set(rows.map((r) => String(col.getValue(r))))).sort();
      map[col.key] = vals;
    });
    return map;
  }, [rows, columns]);

  const openVals = openFilterCol ? uniqueValuesByCol[openFilterCol] || [] : [];
  const openSelectedCount = openFilterCol ? colFilters[openFilterCol]?.size || 0 : 0;
  const openAllSelected = openVals.length > 0 && openSelectedCount === openVals.length;
  const openSomeSelected = openSelectedCount > 0 && openSelectedCount < openVals.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = openSomeSelected;
    }
  }, [openSomeSelected, openFilterCol]);

  const handleDoubleClickHeader = (key: string) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortKey(null);
      setSortDir(null);
    }
  };

  const toggleFilterVal = (colKey: string, val: string) => {
    setColFilters((prev) => {
      const curr = new Set(prev[colKey] || []);
      if (curr.has(val)) curr.delete(val);
      else curr.add(val);
      const next = { ...prev };
      if (curr.size === 0) delete next[colKey];
      else next[colKey] = curr;
      return next;
    });
  };

  const toggleSelectAllCol = (colKey: string) => {
    const vals = uniqueValuesByCol[colKey] || [];
    setColFilters((prev) => {
      const next = { ...prev };
      const currCount = prev[colKey]?.size || 0;
      if (currCount === vals.length) {
        delete next[colKey];
      } else {
        next[colKey] = new Set(vals);
      }
      return next;
    });
  };

  const activeFilterCount = Object.keys(colFilters).length;

  const processedRows = useMemo(() => {
    let out = rows.filter((r) => {
      for (const col of columns) {
        const activeSet = colFilters[col.key];
        if (activeSet && activeSet.size > 0) {
          if (!activeSet.has(String(col.getValue(r)))) return false;
        }
      }
      return true;
    });

    if (sortKey && sortDir) {
      const col = columns.find((c) => c.key === sortKey);
      if (col) {
        out = [...out].sort((a, b) => {
          const va = col.sortValue ? col.sortValue(a) : col.getValue(a);
          const vb = col.sortValue ? col.sortValue(b) : col.getValue(b);
          if (typeof va === 'number' && typeof vb === 'number') {
            return sortDir === 'asc' ? va - vb : vb - va;
          }
          return sortDir === 'asc'
            ? String(va).localeCompare(String(vb))
            : String(vb).localeCompare(String(va));
        });
      }
    }
    return out;
  }, [rows, columns, colFilters, sortKey, sortDir]);

  const activeColDef = openFilterCol ? columns.find((c) => c.key === openFilterCol) : null;

  return (
    <div>
      {activeFilterCount > 0 && (
        <div className="flex items-center justify-between mb-2.5 px-1 text-[11px]">
          <span className="text-[var(--ink-muted)]">
            Showing <strong className="text-[var(--ink)]">{processedRows.length}</strong> of {rows.length} rows
            ({activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''} active)
          </span>
          <button
            type="button"
            onClick={() => setColFilters({})}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg aether-subtle text-[var(--status-blue)] font-semibold hover:opacity-80 cursor-pointer"
          >
            <X className="w-3 h-3" />
            Clear All Filters
          </button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)] select-none">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                const isFiltered = (colFilters[col.key]?.size || 0) > 0;
                return (
                  <th
                    key={col.key}
                    onDoubleClick={() => handleDoubleClickHeader(col.key)}
                    title="Double-click to sort Asc/Desc"
                    className={`pb-2.5 pr-3 font-medium relative cursor-pointer ${
                      col.align === 'center' ? 'text-center' : ''
                    }`}
                  >
                    <div
                      className={`inline-flex items-center gap-1 ${
                        col.align === 'center' ? 'justify-center' : ''
                      }`}
                    >
                      <span>{col.label}</span>
                      {isSorted && sortDir === 'asc' && <ArrowUp className="w-3 h-3 text-[var(--status-blue)]" />}
                      {isSorted && sortDir === 'desc' && <ArrowDown className="w-3 h-3 text-[var(--status-blue)]" />}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (openFilterCol === col.key) {
                            setOpenFilterCol(null);
                          } else {
                            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            const left = Math.min(rect.left, window.innerWidth - 230);
                            const top = Math.min(rect.bottom + 6, window.innerHeight - 280);
                            setDropdownPos({ top, left: Math.max(8, left) });
                            setOpenFilterCol(col.key);
                          }
                        }}
                        title={`Filter ${col.label}`}
                        className={`p-0.5 rounded hover:bg-[var(--surface-subtle)] ${
                          isFiltered ? 'text-[var(--status-blue)]' : 'opacity-50 hover:opacity-100'
                        }`}
                      >
                        <Filter className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {processedRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-8 text-center text-xs text-[var(--ink-muted)]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              processedRows.map((row) => (
                <tr key={rowKey(row)} className="hover:bg-[var(--surface-subtle)] transition">
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`py-2.5 pr-3 ${col.align === 'center' ? 'text-center' : ''}`}
                    >
                      {col.render ? col.render(row) : String(col.getValue(row))}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {openFilterCol &&
        activeColDef &&
        dropdownPos &&
        createPortal(
          <div
            ref={dropdownRef}
            onClick={(e) => e.stopPropagation()}
            style={{ top: dropdownPos.top, left: dropdownPos.left }}
            className="fixed w-56 aether-card rounded-xl shadow-2xl z-[120] p-2.5 text-left font-normal text-[var(--ink)] border border-[var(--border-hairline)]"
          >
            <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[var(--border-hairline)] text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
              <span>Filter: {activeColDef.label}</span>
              {(colFilters[openFilterCol]?.size || 0) > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setColFilters((p) => {
                      const n = { ...p };
                      delete n[openFilterCol];
                      return n;
                    })
                  }
                  className="text-[var(--status-blue)] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <label className="flex items-center gap-2 px-1.5 py-1 mb-1 rounded hover:bg-[var(--surface-subtle)] cursor-pointer text-[11px] font-semibold border-b border-[var(--border-hairline)]">
              <input
                ref={selectAllRef}
                type="checkbox"
                checked={openAllSelected}
                onChange={() => toggleSelectAllCol(openFilterCol)}
                className="rounded"
              />
              <span>{openAllSelected ? 'Deselect All' : 'Select All'}</span>
            </label>

            <div className="max-h-52 overflow-y-auto space-y-1">
              {openVals.map((v) => {
                const checked = colFilters[openFilterCol]?.has(v) || false;
                return (
                  <label
                    key={v}
                    className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-[var(--surface-subtle)] cursor-pointer text-[11px]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFilterVal(openFilterCol, v)}
                      className="rounded"
                    />
                    <span className="truncate">{v || '—'}</span>
                  </label>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
