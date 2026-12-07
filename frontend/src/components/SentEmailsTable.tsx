'use client';

import React from 'react';
import useSWR from 'swr';
import { DataTable, Column } from './DataTable';
import { EmailJobItem } from '../app/dashboard/page';
import { CheckCircle2 } from 'lucide-react';

/**
 * ============================================================================
 * SENT EMAILS HISTORY TABLE COMPONENT (components/SentEmailsTable.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Displays successfully delivered email jobs (`status === 'SENT'`).
 * - Shows recipient, subject snippet, delivery timestamp (`sentAt`), and success badge.
 * - Auto-refreshes every 5 seconds via SWR to capture newly completed dispatches.
 * 
 * 💡 Hinglish Crux:
 * Ye table un sabhi emails ko dikhata hai jo successfully deliver ho chuki hain (`SENT`).
 * Isme actual delivery time (`sentAt`) aur sender info live SWR polling se dikhti hai.
 * 
 * CONTROL FLOW:
 * SWR issues GET `/api/emails?status=sent&limit=50`. Express returns delivered
 * records, and `DataTable` displays them in descending chronological order.
 */

/**
 * fetcher()
 * 💡 Hinglish Crux: SWR ke liye standard fetch helper function jo delivered emails ka JSON lata hai.
 */
// Calls the backend as the signed-in user (adds their token, see lib/api.ts)
const fetcher = async (path: string) => {
  const json = await apiFetch<{ data?: EmailJobItem[] }>(path);
  return json.data || [];
};

import { apiFetch } from '@/lib/api';

export interface SentEmailsTableProps {
  onError?: (err: Error) => void;
}

/**
 * SentEmailsTable Component
 * 💡 Hinglish Crux (Data Flow & Work):
 * SWR se `/api/emails?status=sent` se delivered emails fetch karta hai.
 * Har 5s me auto-poll karta hai taaki naye deliver huye emails top par show hote rahein.
 */
export function SentEmailsTable({ onError }: SentEmailsTableProps) {
  const endpoint = '/api/emails?status=sent&limit=50';

  const { data: rows = [], error, isLoading } = useSWR<EmailJobItem[]>(
    endpoint,
    fetcher,
    {
      refreshInterval: 5000,
      onError: (err) => {
        if (onError) onError(err);
      },
    }
  );

  const columns: Column<EmailJobItem>[] = [
    {
      key: 'recipientEmail',
      header: 'Recipient',
      render: (row) => <span className="font-semibold text-[#23456c]">{row.recipientEmail}</span>,
    },
    {
      key: 'subject',
      header: 'Subject & Content',
      render: (row) => (
        <div className="max-w-xs">
          <p className="font-medium text-[#23456c] truncate">{row.subject}</p>
          <p className="text-[11px] text-[#627289] truncate mt-0.5">{row.body}</p>
        </div>
      ),
    },
    {
      key: 'sentAt',
      header: 'Sent Time',
      render: (row) => (
        <span className="text-[#627289]">
          {row.sentAt ? new Date(row.sentAt).toLocaleString() : 'N/A'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
          <CheckCircle2 className="h-3 w-3" /> Sent
        </span>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      isLoading={isLoading}
      emptyMessage="No sent emails found in history."
    />
  );
}
