'use client';

import React from 'react';
import { EmailsTable } from './EmailsTable';

/**
 * ============================================================================
 * SENT EMAILS TABLE (components/SentEmailsTable.tsx)
 * ============================================================================
 * Thin wrapper kept so existing imports keep working. All columns, fetching,
 * loading, error and empty states live in components/EmailsTable.tsx.
 *
 * 💡 Hinglish Crux: Asli table logic `EmailsTable.tsx` me hai; ye file sirf
 * `status="sent"` pass karti hai.
 */
export interface SentEmailsTableProps {
  /** Shown when the table is empty */
  emptyAction?: React.ReactNode;
}

export function SentEmailsTable({ emptyAction }: SentEmailsTableProps) {
  return <EmailsTable status="sent" emptyAction={emptyAction} />;
}
