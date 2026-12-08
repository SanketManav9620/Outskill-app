'use client';

import React from 'react';

/**
 * ============================================================================
 * GENERIC REUSABLE DATA TABLE COMPONENT (components/DataTable.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Strongly typed, reusable table with custom cell renderers (`render: (row) => ...`).
 * - Four states, each with its own look:
 *   loading  → paper skeleton rows
 *   error    → what went wrong + a "Try again" button
 *   empty    → a title, guidance and an optional action (e.g. "Compose new email")
 *   rows     → a table on wide screens, stacked cards on phones (no sideways scrolling)
 *
 * 💡 Hinglish Crux:
 * Ye reusable table component hai. Loading pe skeleton, error pe "Try again", khali hone pe
 * ek seedha action, aur data hone pe table dikhata hai. Mobile pe table ki jagah cards
 * dikhte hain taaki side-scroll na karna pade.
 *
 * PROPS:
 * - columns: Column definitions (`key`, `header`, optional `render`, `align`).
 * - rows: Records to display.
 * - isLoading: Show skeleton rows.
 * - error / onRetry: Show an error panel with a retry button.
 * - emptyTitle / emptyMessage / emptyAction: What to show when there are no rows.
 * - caption: Accessible name for the table (read by screen readers).
 */

export interface Column<T = any> {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  align?: 'left' | 'right';
}

export interface DataTableProps<T = any> {
  columns: Column<T>[];
  rows: T[];
  isLoading: boolean;
  caption?: string;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
}

function PostmarkMark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle
        cx="20"
        cy="20"
        r="13.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="2 2.2"
      />
      <path
        d="M12.5 15.5h15v10h-15z M12.5 15.5l7.5 5.6 7.5-5.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const shell = 'overflow-hidden rounded-2xl border border-kraft bg-slip shadow-paper';

export function DataTable<T = any>({
  columns,
  rows,
  isLoading,
  caption,
  error,
  onRetry,
  emptyTitle = 'Nothing here yet',
  emptyMessage = 'No emails to show.',
  emptyAction,
}: DataTableProps<T>) {
  // Keep showing rows we already have while a background refresh is running
  if (isLoading && rows.length === 0) {
    return (
      <div className={shell} aria-busy="true" aria-label="Loading emails">
        <div className="border-b border-kraft/60 bg-paper/70 px-6 py-3.5">
          <div className="h-3 w-40 animate-pulse rounded-full bg-kraft/40" />
        </div>
        <ul className="divide-y divide-kraft/40">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="flex items-center gap-6 px-6 py-5">
              <div className="h-3.5 w-1/5 animate-pulse rounded-full bg-kraft/35" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-2/5 animate-pulse rounded-full bg-kraft/35" />
                <div className="h-3 w-3/5 animate-pulse rounded-full bg-kraft/25" />
              </div>
              <div className="hidden h-3.5 w-24 animate-pulse rounded-full bg-kraft/35 sm:block" />
              <div className="h-7 w-24 animate-pulse rounded-full bg-kraft/30" />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (error && rows.length === 0) {
    return (
      <div className={`${shell} flex flex-col items-center px-6 py-14 text-center`} role="alert">
        <PostmarkMark className="h-12 w-12 text-fail" />
        <h3 className="mt-4 font-display text-xl text-ink">Couldn&apos;t load these emails</h3>
        <p className="mt-1.5 max-w-md text-[15px] text-ink-soft">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-5 rounded-full border-[1.5px] border-ink px-5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-ink hover:text-slip"
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className={`${shell} flex flex-col items-center px-6 py-14 text-center`}>
        <PostmarkMark className="h-12 w-12 -rotate-12 text-plum" />
        <h3 className="mt-4 font-display text-xl text-ink">{emptyTitle}</h3>
        <p className="mt-1.5 max-w-md text-[15px] text-ink-soft">{emptyMessage}</p>
        {emptyAction && <div className="mt-5">{emptyAction}</div>}
      </div>
    );
  }

  const cell = (col: Column<T>, row: T) => (col.render ? col.render(row) : (row as any)[col.key]);

  return (
    <div className={shell}>
      {/* Wide screens: a real table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-[15px]">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="border-b border-kraft/70 bg-paper/70">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-6 py-3.5 text-[13px] font-semibold text-ink-soft ${
                    col.align === 'right' ? 'text-right' : ''
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-kraft/40">
            {rows.map((row: any, rowIdx: number) => (
              <tr key={row.id || rowIdx} className="transition-colors hover:bg-paper/50">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-6 py-4 align-middle ${col.align === 'right' ? 'text-right' : ''}`}
                  >
                    {cell(col, row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones: stacked cards */}
      <ul className="divide-y divide-kraft/40 md:hidden" aria-label={caption}>
        {rows.map((row: any, rowIdx: number) => (
          <li key={row.id || rowIdx} className="space-y-3 px-5 py-4">
            {columns.map((col) => (
              <div key={col.key} className="flex items-start justify-between gap-4">
                <span className="shrink-0 pt-0.5 text-[13px] text-ink-soft">{col.header}</span>
                <div className="min-w-0 text-right text-[15px]">{cell(col, row)}</div>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
