'use client';

import React from 'react';
import { EmailsTable } from './EmailsTable';

/**
 * ============================================================================
 * FAILED EMAILS TABLE (components/FailedEmailsTable.tsx)
 * ============================================================================
 * Thin wrapper kept so existing imports keep working. All columns, fetching,
 * loading, error and empty states live in components/EmailsTable.tsx.
 *
 * 💡 Hinglish Crux: Asli table logic `EmailsTable.tsx` me hai; ye file sirf
 * `status="failed"` pass karti hai.
 */
export interface FailedEmailsTableProps {
  /** Shown when the table is empty */
  emptyAction?: React.ReactNode;
}

export function FailedEmailsTable({ emptyAction }: FailedEmailsTableProps) {
  return <EmailsTable status="failed" emptyAction={emptyAction} />;
}
