import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Filter } from 'lucide-react';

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
}

export function SortableFilterTable<T>({
  rows,
  columns,
  rowKey,
  emptyMessage = 'No matching rows.',
}: SortableFilterTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>(null);
  const [colFilters, setColFilters] = useState<Record<string, Set<string>>>({});
  const [openFilterCol, setOpenFilterCol] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenFilterCol(null);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const uniqueValuesByCol = useMemo(() => {
    const map: Record<string, string[]> = {};
    columns.forEach((col) => {
      const vals = Array.from(new Set(rows.map((r) => String(col.getValue(r))))).sort();
      map[col.key] = vals;
    });
    return map;
  }, [rows, columns]);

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

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)] select-none">
            {columns.map((col) => {
              const isSorted = sortKey === col.key;
              const isFiltered = (colFilters[col.key]?.size || 0) > 0;
              const vals = uniqueValuesByCol[col.key] || [];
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
                        setOpenFilterCol(openFilterCol === col.key ? null : col.key);
                      }}
                      title={`Filter ${col.label}`}
                      className={`p-0.5 rounded hover:bg-[var(--surface-subtle)] ${
                        isFiltered ? 'text-[var(--status-blue)]' : 'opacity-50 hover:opacity-100'
                      }`}
                    >
                      <Filter className="w-2.5 h-2.5" />
                    </button>
                  </div>

                  {openFilterCol === col.key && (
                    <div
                      ref={dropdownRef}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute left-0 top-7 w-52 aether-card rounded-xl shadow-2xl z-50 p-2 text-left font-normal text-[var(--ink)]"
                    >
                      <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[var(--border-hairline)] text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                        <span>Filter: {col.label}</span>
                        {isFiltered && (
                          <button
                            type="button"
                            onClick={() =>
                              setColFilters((p) => {
                                const n = { ...p };
                                delete n[col.key];
                                return n;
                              })
                            }
                            className="text-[var(--status-blue)] hover:underline"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="max-h-44 overflow-y-auto space-y-1">
                        {vals.map((v) => {
                          const checked = colFilters[col.key]?.has(v) || false;
                          return (
                            <label
                              key={v}
                              className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-[var(--surface-subtle)] cursor-pointer text-[11px]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleFilterVal(col.key, v)}
                                className="rounded"
                              />
                              <span className="truncate">{v || '—'}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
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
  );
}
