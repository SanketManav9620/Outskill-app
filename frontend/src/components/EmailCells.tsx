'use client';

import React from 'react';
import type { EmailJobItem } from '@/app/dashboard/page';

/**
 * ============================================================================
 * SHARED TABLE CELLS (components/EmailCells.tsx)
 * ============================================================================
 * The pieces every email table uses, so Scheduled, Sent, Failed and search
 * results all read the same way:
 * - StatusChip: the status label (same look as the landing page board)
 * - RecipientCell, MessageCell: who it goes to, subject and a body preview
 * - TimeCell: "Today, 14:30" plus "in 12 min" / "3 min ago"
 *
 * 💡 Hinglish Crux: Teeno tables me same cell components use hote hain, taaki status,
 * time aur message har jagah ek jaise dikhein. Time ko "Today, 14:30" aur "in 12 min"
 * jaisa readable banaya gaya hai.
 */

type Status = EmailJobItem['status'];

const STATUS_STYLE: Record<Status, { label: string; className: string }> = {
  SCHEDULED: {
    label: 'Scheduled',
    className: 'border-dashed border-ink-soft/70 text-ink-soft',
  },
  SENT: {
    label: 'Sent',
    className: 'border-sent/60 bg-sent/10 text-sent',
  },
  FAILED: {
    label: 'Failed',
    className: 'border-fail/60 bg-fail/10 text-fail',
  },
};

export function StatusChip({ status }: { status: Status }) {
  const style = STATUS_STYLE[status] ?? STATUS_STYLE.SCHEDULED;
  return (
    <span
      className={`inline-flex min-w-[6.25rem] justify-center rounded-full border px-3 py-1 text-[13px] font-semibold ${style.className}`}
    >
      {style.label}
    </span>
  );
}

export function RecipientCell({ email }: { email: string }) {
  return (
    <span className="block max-w-[16rem] truncate font-semibold text-ink" title={email}>
      {email}
    </span>
  );
}

export function MessageCell({ subject, body }: { subject: string; body: string }) {
  return (
    <div className="max-w-[22rem]">
      <p className="truncate font-medium text-ink" title={subject}>
        {subject}
      </p>
      <p className="mt-0.5 truncate text-[13px] text-ink-soft">{body}</p>
    </div>
  );
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** "Today, 14:30", "Tomorrow, 09:00", "Yesterday, 18:05" or "8 Dec, 14:30" (adds the year if not this year). */
export function formatWhen(date: Date, now = new Date()): string {
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (sameDay(date, now)) return `Today, ${time}`;
  if (sameDay(date, tomorrow)) return `Tomorrow, ${time}`;
  if (sameDay(date, yesterday)) return `Yesterday, ${time}`;
  const day = date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
  return `${day}, ${time}`;
}

/** "in 12 min", "3 h ago", "just now". */
export function formatRelative(date: Date, now = new Date()): string {
  const diffMs = date.getTime() - now.getTime();
  const abs = Math.abs(diffMs);
  const minutes = Math.round(abs / 60_000);
  if (minutes < 1) return diffMs >= 0 ? 'any moment' : 'just now';
  let amount: string;
  if (minutes < 60) amount = `${minutes} min`;
  else if (minutes < 48 * 60) amount = `${Math.round(minutes / 60)} h`;
  else amount = `${Math.round(minutes / (60 * 24))} days`;
  return diffMs >= 0 ? `in ${amount}` : `${amount} ago`;
}

export function TimeCell({ value, empty = 'Not yet' }: { value?: string | null; empty?: string }) {
  if (!value) return <span className="text-ink-soft">{empty}</span>;
  const date = new Date(value);
  return (
    <time
      dateTime={date.toISOString()}
      title={date.toLocaleString()}
      className="block whitespace-nowrap"
    >
      <span className="font-medium text-ink">{formatWhen(date)}</span>
      <span className="mt-0.5 block text-[13px] text-ink-soft">{formatRelative(date)}</span>
    </time>
  );
}
