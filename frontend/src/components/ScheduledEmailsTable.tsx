'use client';

import React from 'react';
import { EmailsTable } from './EmailsTable';

/**
 * ============================================================================
 * SCHEDULED EMAILS TABLE (components/ScheduledEmailsTable.tsx)
 * ============================================================================
 * Thin wrapper kept so existing imports keep working. All columns, fetching,
 * loading, error and empty states live in components/EmailsTable.tsx.
 *
 * 💡 Hinglish Crux: Asli table logic `EmailsTable.tsx` me hai; ye file sirf
 * `status="scheduled"` pass karti hai.
 */
export interface ScheduledEmailsTableProps {
  /** Shown when the table is empty */
  emptyAction?: React.ReactNode;
}

export function ScheduledEmailsTable({ emptyAction }: ScheduledEmailsTableProps) {
  return <EmailsTable status="scheduled" emptyAction={emptyAction} />;
}
