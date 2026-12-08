'use client';

import React from 'react';
import useSWR from 'swr';
import { DataTable, Column } from './DataTable';
import { MessageCell, RecipientCell, StatusChip, TimeCell } from './EmailCells';
import type { EmailJobItem } from '@/app/dashboard/page';
import { apiFetch } from '@/lib/api';

/**
 * ============================================================================
 * EMAILS TABLE (components/EmailsTable.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - One table for all three queues: `status="scheduled" | "sent" | "failed"`.
 * - Fetches `/api/emails?status=...&limit=50` as the signed-in user via SWR and
 *   refreshes every 5 seconds.
 * - Each status picks its own time column (leaves at / sent at / failure reason)
 *   and its own empty-state text.
 * - Load errors are shown inside the table with a "Try again" button instead of a
 *   new toast every 5 seconds while the server is down.
 *
 * 💡 Hinglish Crux:
 * Pehle Scheduled, Sent aur Failed ke liye teen almost-same files thi. Ab ek hi table hai jo
 * `status` prop se decide karta hai kaunse columns aur kaunsa empty message dikhana hai.
 * Har 5 second me data refresh hota hai.
 */

export type EmailsTableStatus = 'scheduled' | 'sent' | 'failed';

const fetcher = async (path: string) => {
  const json = await apiFetch<{ data?: EmailJobItem[] }>(path);
  return json.data || [];
};

const recipientCol: Column<EmailJobItem> = {
  key: 'recipientEmail',
  header: 'To',
  render: (row) => <RecipientCell email={row.recipientEmail} />,
};

const messageCol: Column<EmailJobItem> = {
  key: 'subject',
  header: 'Message',
  render: (row) => <MessageCell subject={row.subject} body={row.body} />,
};

const statusCol: Column<EmailJobItem> = {
  key: 'status',
  header: 'Status',
  align: 'right',
  render: (row) => <StatusChip status={row.status} />,
};

const CONFIG: Record<
  EmailsTableStatus,
  { caption: string; columns: Column<EmailJobItem>[]; emptyTitle: string; emptyMessage: string }
> = {
  scheduled: {
    caption: 'Scheduled emails',
    columns: [
      recipientCol,
      messageCol,
      {
        key: 'scheduledAt',
        header: 'Leaves at',
        render: (row) => <TimeCell value={row.scheduledAt} />,
      },
      statusCol,
    ],
    emptyTitle: 'Nothing scheduled',
    emptyMessage:
      'Write an email, add your recipients and pick a time. It will wait here until it leaves.',
  },
  sent: {
    caption: 'Sent emails',
    columns: [
      recipientCol,
      messageCol,
      { key: 'sentAt', header: 'Sent', render: (row) => <TimeCell value={row.sentAt} /> },
      statusCol,
    ],
    emptyTitle: 'No emails sent yet',
    emptyMessage: 'Emails show up here the moment they are delivered.',
  },
  failed: {
    caption: 'Failed emails',
    columns: [
      recipientCol,
      messageCol,
      {
        key: 'errorMessage',
        header: 'Why it failed',
        render: (row) => (
          <span
            className="block max-w-[18rem] truncate text-[14px] font-medium text-fail"
            title={row.errorMessage || undefined}
          >
            {row.errorMessage || 'No reason was recorded'}
          </span>
        ),
      },
      statusCol,
    ],
    emptyTitle: 'No failed emails',
    emptyMessage:
      'Every email has gone through. Anything that fails after 3 tries will be listed here with the reason.',
  },
};

export interface EmailsTableProps {
  status: EmailsTableStatus;
  /** Shown in the empty state, e.g. a "Compose new email" button */
  emptyAction?: React.ReactNode;
}

export function EmailsTable({ status, emptyAction }: EmailsTableProps) {
  const config = CONFIG[status];
  const {
    data: rows = [],
    error,
    isLoading,
    mutate,
  } = useSWR<EmailJobItem[]>(`/api/emails?status=${status}&limit=50`, fetcher, {
    refreshInterval: 5000,
  });

  return (
    <DataTable
      caption={config.caption}
      columns={config.columns}
      rows={rows}
      isLoading={isLoading}
      error={error ? error.message || 'Something went wrong while loading.' : null}
      onRetry={() => mutate()}
      emptyTitle={config.emptyTitle}
      emptyMessage={config.emptyMessage}
      emptyAction={status === 'scheduled' ? emptyAction : undefined}
    />
  );
}
