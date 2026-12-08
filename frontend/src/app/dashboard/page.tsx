'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { Plus, Search, X } from 'lucide-react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { ComposeModal } from '@/components/ComposeModal';
import { EmailsTable, EmailsTableStatus } from '@/components/EmailsTable';
import { DataTable, Column } from '@/components/DataTable';
import { MessageCell, RecipientCell, StatusChip, TimeCell } from '@/components/EmailCells';
import { apiFetch, getSlackConnectUrl } from '@/lib/api';

/**
 * ============================================================================
 * MAIN DASHBOARD PAGE (app/dashboard/page.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - The signed-in home: a greeting with "Compose new email", a summary row that
 *   doubles as the tabs (Scheduled / Sent / Failed with live counts), a search
 *   box, and the table for the selected tab.
 * - Polls the three counts every 5 seconds.
 * - Searches (Elasticsearch, Postgres fallback) 300 ms after typing stops.
 * - Handles the Slack connect flow and its ?slack= result on return.
 *
 * 💡 Hinglish Crux:
 * Ye login ke baad ka main page hai. Upar greeting aur "Compose new email" button,
 * phir ek row jisme Scheduled/Sent/Failed ke counts hain (yahi tabs ka kaam bhi karti hai),
 * phir search aur table. Counts har 5 second me refresh hote hain. Search typing rukne
 * ke 300ms baad chalti hai taaki har letter pe request na jaye.
 */

// Interface matching the backend EmailJob JSON response contract
export interface EmailJobItem {
  id: string;
  subject: string;
  body: string;
  recipientEmail: string;
  senderId: string;
  status: 'SCHEDULED' | 'SENT' | 'FAILED';
  scheduledAt: string;
  sentAt?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  sender?: {
    name: string;
    fromEmail: string;
  };
}

type Toast = { kind: 'success' | 'error'; text: string } | null;

const TABS: { id: EmailsTableStatus; label: string; note: string }[] = [
  { id: 'scheduled', label: 'Scheduled', note: 'Waiting to leave' },
  { id: 'sent', label: 'Sent', note: 'Delivered' },
  { id: 'failed', label: 'Failed', note: 'Need a look' },
];

const TITLES: Record<EmailsTableStatus, { title: string; description: string }> = {
  scheduled: {
    title: 'Scheduled emails',
    description: 'Each one leaves at its time, and no sender goes over its hourly limit.',
  },
  sent: {
    title: 'Sent emails',
    description: 'Delivered emails, newest first.',
  },
  failed: {
    title: 'Failed emails',
    description: 'Tried 3 times without getting through. The reason is next to each one.',
  },
};

const searchColumns: Column<EmailJobItem>[] = [
  {
    key: 'recipientEmail',
    header: 'To',
    render: (row) => <RecipientCell email={row.recipientEmail} />,
  },
  {
    key: 'subject',
    header: 'Message',
    render: (row) => <MessageCell subject={row.subject} body={row.body} />,
  },
  {
    key: 'when',
    header: 'When',
    render: (row) => <TimeCell value={row.sentAt || row.scheduledAt} />,
  },
  {
    key: 'status',
    header: 'Status',
    align: 'right',
    render: (row) => <StatusChip status={row.status} />,
  },
];

function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const firstName = session?.user?.name?.split(' ')[0];

  const [activeTab, setActiveTab] = useState<EmailsTableStatus>('scheduled');

  // Worked out in the browser: the server's clock and timezone may differ from the user's
  const [hello, setHello] = useState('Hello');
  useEffect(() => setHello(greeting()), []);

  // Search: `searchQuery` follows the input; `debouncedQuery` drives the request
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResults, setSearchResults] = useState<EmailJobItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchRequestId = useRef(0);
  const [searchAttempt, setSearchAttempt] = useState(0);

  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [toast, setToast] = useState<Toast>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();

  const [slackConnected, setSlackConnected] = useState(false);
  const [slackTeamName, setSlackTeamName] = useState<string | null>(null);

  const [metrics, setMetrics] = useState<Record<EmailsTableStatus, number> | null>(null);

  /**
   * showToast()
   * 💡 Hinglish Crux: Ek hi jagah se success/error message 5 second ke liye dikhata hai.
   */
  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    clearTimeout(toastTimer.current);
    setToast({ kind, text });
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  /**
   * fetchMetrics()
   * 💡 Hinglish Crux: Scheduled, Sent aur Failed ka count ek sath mangata hai (har 5 second).
   */
  const fetchMetrics = useCallback(async () => {
    try {
      const totalOf = (json: any) =>
        json.pagination?.total ?? json.totalCount ?? (json.data?.length || 0);
      const [sched, sent, failed] = await Promise.all([
        apiFetch('/api/emails?status=scheduled&limit=1'),
        apiFetch('/api/emails?status=sent&limit=1'),
        apiFetch('/api/emails?status=failed&limit=1'),
      ]);
      setMetrics({ scheduled: totalOf(sched), sent: totalOf(sent), failed: totalOf(failed) });
    } catch {
      // The table below shows the load error; the counts just keep their last value
    }
  }, []);

  useEffect(() => {
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 5000);
    return () => clearInterval(interval);
  }, [fetchMetrics]);

  // Wait until typing pauses before searching
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  /**
   * Search effect
   * 💡 Hinglish Crux: Sirf latest search ka result dikhata hai; purani slow response naye
   * result ko overwrite nahi kar sakti (requestId check).
   */
  useEffect(() => {
    if (!debouncedQuery) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }
    const requestId = ++searchRequestId.current;
    setIsSearching(true);
    setSearchError(null);
    apiFetch<{ data?: EmailJobItem[] }>(
      `/api/emails/search?q=${encodeURIComponent(debouncedQuery)}&status=${activeTab}`,
    )
      .then((json) => {
        if (requestId === searchRequestId.current) setSearchResults(json.data || []);
      })
      .catch((err: Error) => {
        if (requestId === searchRequestId.current) setSearchError(err.message || 'Search failed.');
      })
      .finally(() => {
        if (requestId === searchRequestId.current) setIsSearching(false);
      });
  }, [debouncedQuery, activeTab, searchAttempt]);

  const checkSlackStatus = useCallback(async () => {
    try {
      const json = await apiFetch('/api/slack/status');
      setSlackConnected(json.connected);
      setSlackTeamName(json.teamName || json.teamId || null);
    } catch (err) {
      console.error('Failed to fetch Slack status:', err);
    }
  }, []);

  useEffect(() => {
    checkSlackStatus();
  }, [checkSlackStatus]);

  /**
   * Slack OAuth return handler
   * 💡 Hinglish Crux: Slack connect karke backend `/dashboard?slack=...` pe wapas bhejta hai.
   * Yaha us result ka toast dikhate hain aur URL se `?slack=` hata dete hain.
   */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const slackResult = params.get('slack');
    if (!slackResult) return;
    if (slackResult === 'connected') {
      showToast('success', 'Slack connected. Hourly-limit alerts will go to your channel.');
    } else if (slackResult === 'denied') {
      showToast('error', 'Slack was not connected because access was not approved.');
    } else {
      showToast('error', 'Slack could not be connected. Try Connect Slack again.');
    }
    params.delete('slack');
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
  }, [showToast]);

  const handleConnectSlack = async () => {
    try {
      window.location.href = await getSlackConnectUrl();
    } catch (err: any) {
      showToast('error', err.message || 'Could not start the Slack connection.');
    }
  };

  const handleComposeSuccess = (count: number) => {
    showToast('success', `${count} email${count === 1 ? '' : 's'} scheduled.`);
    setActiveTab('scheduled');
    fetchMetrics();
  };

  // Arrow keys move between tabs (standard tablist behaviour)
  const onTabKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
    setActiveTab(TABS[next].id);
    document.getElementById(`tab-${TABS[next].id}`)?.focus();
  };

  const composeButton = (
    <button
      type="button"
      id="compose-email-btn"
      onClick={() => setIsComposeOpen(true)}
      className="inline-flex items-center gap-2 rounded-full bg-plum px-5 py-2.5 text-[15px] font-semibold text-white shadow-lift transition-colors hover:bg-plum-deep active:translate-y-px"
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
      Compose new email
    </button>
  );

  const searching = debouncedQuery !== '';
  const heading = TITLES[activeTab];

  return (
    <DashboardLayout
      slackConnected={slackConnected}
      slackTeamName={slackTeamName}
      onConnectSlack={handleConnectSlack}
    >
      {/* Greeting + primary action */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[2.1rem] leading-tight text-ink sm:text-[2.6rem]">
            {hello}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-soft">
            {metrics
              ? metrics.scheduled > 0
                ? `${metrics.scheduled} email${metrics.scheduled === 1 ? ' is' : 's are'} waiting to go out.`
                : 'Nothing is waiting to go out right now.'
              : 'Checking your queue…'}
          </p>
        </div>
        {composeButton}
      </div>

      {/* Summary row = tabs */}
      <div className="mt-8 grid grid-cols-3 overflow-hidden rounded-2xl border border-kraft bg-paper shadow-paper lg:grid-cols-4">
        <div role="tablist" aria-label="Email queues" className="contents">
          {TABS.map((tab, i) => {
            const selected = activeTab === tab.id;
            const count = metrics?.[tab.id];
            const alert = tab.id === 'failed' && (count ?? 0) > 0;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="queue-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => onTabKeyDown(e, i)}
                className={`relative px-4 py-4 text-left transition-colors sm:px-6 sm:py-5 ${
                  i > 0 ? 'border-l border-kraft/60' : ''
                } ${selected ? 'bg-slip' : 'hover:bg-slip/50'}`}
              >
                <span
                  className={`absolute inset-x-0 top-0 h-[3px] ${selected ? 'bg-plum' : 'bg-transparent'}`}
                  aria-hidden="true"
                />
                <span
                  className={`block text-sm font-semibold ${selected ? 'text-ink' : 'text-ink-soft'}`}
                >
                  {tab.label}
                </span>
                <span
                  className={`mt-1 block font-display text-3xl tabular-nums sm:text-4xl ${
                    alert ? 'text-fail' : 'text-ink'
                  }`}
                >
                  {count ?? '–'}
                </span>
                <span className="mt-0.5 hidden text-[13px] text-ink-soft sm:block">{tab.note}</span>
              </button>
            );
          })}
        </div>
        <div className="hidden border-l border-kraft/60 px-6 py-5 lg:block">
          <span className="block text-sm font-semibold text-ink-soft">Hourly limit</span>
          <span className="mt-1 block font-display text-4xl text-ink">
            100<span className="ml-1 font-sans text-base text-ink-soft">/ sender</span>
          </span>
          <span className="mt-0.5 block text-[13px] text-ink-soft">
            The rest wait for the next hour
          </span>
        </div>
      </div>

      {/* Section heading + search */}
      <div className="mt-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-display text-2xl text-ink">
            {searching ? `Results for “${debouncedQuery}”` : heading.title}
          </h2>
          <p className="mt-1 text-[15px] text-ink-soft">
            {searching
              ? isSearching
                ? 'Searching…'
                : `${searchResults.length} match${searchResults.length === 1 ? '' : 'es'} in ${heading.title.toLowerCase()}`
              : heading.description}
          </p>
        </div>
        <div className="relative w-full md:w-80">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
            aria-hidden="true"
          />
          <input
            id="search-input"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search recipient, subject or text"
            aria-label={`Search ${heading.title.toLowerCase()}`}
            className="w-full rounded-full border border-kraft bg-slip py-2.5 pl-10 pr-10 text-[15px] text-ink placeholder:text-ink-soft/80 focus:border-plum focus:outline-none focus:ring-2 focus:ring-plum/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft hover:bg-ink/10 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div id="queue-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="mt-5">
        {searching ? (
          <DataTable
            caption={`Search results for ${debouncedQuery}`}
            columns={searchColumns}
            rows={searchResults}
            isLoading={isSearching}
            error={searchError}
            onRetry={() => setSearchAttempt((n) => n + 1)}
            emptyTitle="No matches"
            emptyMessage={`Nothing in ${heading.title.toLowerCase()} matches “${debouncedQuery}”. Try a different word or another tab.`}
          />
        ) : (
          <EmailsTable key={activeTab} status={activeTab} emptyAction={composeButton} />
        )}
      </div>

      {/* One toast region, announced to screen readers */}
      <div aria-live="polite" className="pointer-events-none fixed bottom-6 right-6 z-50">
        {toast && (
          <div
            className="pointer-events-auto flex max-w-sm items-start gap-3 rounded-2xl bg-ink px-4 py-3.5 text-[15px] text-slip shadow-paper"
            role={toast.kind === 'error' ? 'alert' : 'status'}
          >
            <span
              className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                toast.kind === 'success' ? 'bg-[#7fc8a0]' : 'bg-[#e38d7f]'
              }`}
              aria-hidden="true"
            />
            <span className="flex-1">{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss"
              className="-mr-1 rounded-full p-1 text-slip/70 hover:bg-white/10 hover:text-slip"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <ComposeModal
        isOpen={isComposeOpen}
        onClose={() => setIsComposeOpen(false)}
        onSuccess={handleComposeSuccess}
        onError={(msg) => showToast('error', msg)}
      />
    </DashboardLayout>
  );
}
