'use client';

import React from 'react';
import useSWR from 'swr';
import { DataTable, Column } from './DataTable';
import { EmailJobItem } from '../app/dashboard/page';
import { Clock } from 'lucide-react';

/**
 * ============================================================================
 * SCHEDULED EMAILS QUEUE TABLE COMPONENT (components/ScheduledEmailsTable.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Displays all pending/delayed email jobs waiting in the queue.
 * - Uses SWR (Stale-While-Revalidate) for reactive client data fetching.
 * - Auto-refreshes every 5 seconds (`refreshInterval: 5000`) so user sees jobs
 *   leave the queue in real-time when the background worker processes them.
 * 
 * 💡 Hinglish Crux:
 * Ye table pending scheduled emails dikhata hai. SWR library use karke har 5 second me
 * backend se data refresh karta hai taaki jab worker email dispatch kare, toh table bina page
 * reload kiye live update ho jaye.
 * 
 * CONTROL FLOW:
 * 1. Component mounts in DashboardLayout when activeTab === 'scheduled'.
 * 2. SWR calls `fetcher(endpoint)` with the signed-in user's token.
 * 3. Express API returns matching `SCHEDULED` EmailJob records.
 * 4. Component maps data to columns (Recipient, Subject, Scheduled Time, Status badge)
 *    and renders via `<DataTable>`.
 */

/**
 * fetcher()
 * 💡 Hinglish Crux: SWR ke liye standard fetch utility. Backend endpoint se data nikalta hai aur JSON return karta hai.
 */
// Calls the backend as the signed-in user (adds their token, see lib/api.ts)
const fetcher = async (path: string) => {
  const json = await apiFetch<{ data?: EmailJobItem[] }>(path);
  return json.data || [];
};

import { apiFetch } from '@/lib/api';

export interface ScheduledEmailsTableProps {
  onError?: (err: Error) => void;
}

/**
 * ScheduledEmailsTable Component
 * 💡 Hinglish Crux (Data Flow & Work):
 * SWR hook use karke `/api/emails?status=scheduled` se pending emails mangata hai.
 * `refreshInterval: 5000` set hai, matlab har 5s me backend se background revalidation hoti hai
 * aur jaise hi background worker koi email send karta hai, wo is table se automatically gayab ho jati hai.
 */
export function ScheduledEmailsTable({ onError }: ScheduledEmailsTableProps) {
  const endpoint = '/api/emails?status=scheduled&limit=50';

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
      key: 'scheduledAt',
      header: 'Scheduled Time',
      render: (row) => (
        <span className="text-[#627289]">
          {new Date(row.scheduledAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span className="inline-flex items-center gap-1 rounded-md bg-[#6e2a7e]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#6e2a7e] border border-[#6e2a7e]/20">
          <Clock className="h-3 w-3" /> Scheduled
        </span>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      isLoading={isLoading}
      emptyMessage="No scheduled emails currently in queue."
    />
  );
}
