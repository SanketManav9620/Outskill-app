'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSession, signOut } from 'next-auth/react';
import { LogOut, Slack } from 'lucide-react';
import { clearApiToken } from '@/lib/api';

/**
 * ============================================================================
 * DASHBOARD SHELL LAYOUT COMPONENT (components/DashboardLayout.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - The frame around every dashboard screen, in the same manila style as the
 *   landing page: brand on the left, Slack status and the signed-in account on
 *   the right, page content below.
 * - Tabs, search and "Compose new email" now live in the page itself
 *   (app/dashboard/page.tsx), next to the content they control.
 *
 * 💡 Hinglish Crux:
 * Ye dashboard ka upar wala frame hai: logo, Slack connect/status, user ka naam-photo aur
 * Sign out button. Tabs, search aur compose button ab dashboard page ke andar hain.
 *
 * PROPS:
 * - slackConnected / slackTeamName: show "Slack connected" or a "Connect Slack" button.
 * - onConnectSlack: starts the Slack OAuth flow.
 */

export interface DashboardLayoutProps {
  children: React.ReactNode;
  slackConnected?: boolean;
  slackTeamName?: string | null;
  onConnectSlack?: () => void;
}

function Postmark({ className = '' }: { className?: string }) {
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

export function DashboardLayout({
  children,
  slackConnected = false,
  slackTeamName = null,
  onConnectSlack,
}: DashboardLayoutProps) {
  const { data: session } = useSession();
  const user = session?.user;
  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase();

  return (
    <div className="paper-texture min-h-screen bg-manila text-ink">
      <header className="sticky top-0 z-40 border-b border-ink/15 bg-manila/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-md"
            aria-label="Outskill Mailer home"
          >
            <Postmark className="h-8 w-8 text-plum" />
            <span className="hidden font-display text-xl text-ink sm:inline">Outskill Mailer</span>
          </Link>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {onConnectSlack &&
              (slackConnected ? (
                <div className="flex items-center gap-1 rounded-full border border-sent/40 bg-sent/10 py-1 pl-3 pr-1 text-[13px] font-semibold text-sent">
                  <span className="h-2 w-2 rounded-full bg-sent" aria-hidden="true" />
                  <span className="hidden sm:inline">Slack: {slackTeamName || 'connected'}</span>
                  <span className="sm:hidden">Slack on</span>
                  <button
                    type="button"
                    id="slack-reconnect-btn"
                    onClick={onConnectSlack}
                    className="ml-1 rounded-full px-2.5 py-1 text-ink-soft transition-colors hover:bg-sent/15 hover:text-ink"
                  >
                    Reconnect
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  id="slack-connect-btn"
                  onClick={onConnectSlack}
                  className="flex items-center gap-2 rounded-full border-[1.5px] border-ink/70 px-3.5 py-1.5 text-[13px] font-semibold text-ink transition-colors hover:bg-ink hover:text-slip"
                  aria-label="Connect Slack for hourly-limit alerts"
                >
                  <Slack className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Connect Slack</span>
                </button>
              ))}

            <div className="flex items-center gap-3 border-l border-ink/15 pl-3 sm:pl-4">
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-kraft bg-plum font-display text-base text-white">
                {user?.image ? (
                  <Image src={user.image} alt="" fill sizes="36px" className="object-cover" />
                ) : (
                  <span aria-hidden="true">{initial}</span>
                )}
              </div>
              <div className="hidden min-w-0 leading-tight md:block">
                <p className="truncate text-sm font-semibold text-ink">
                  {user?.name || 'Signed in'}
                </p>
                <p className="truncate text-[13px] text-ink-soft">{user?.email}</p>
              </div>
              <button
                type="button"
                id="logout-btn"
                onClick={() => {
                  // Drop this user's backend token before the next person signs in
                  clearApiToken();
                  signOut({ callbackUrl: '/login' });
                }}
                aria-label="Sign out"
                title="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/10 hover:text-ink"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
