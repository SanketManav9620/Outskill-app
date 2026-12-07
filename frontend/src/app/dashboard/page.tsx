'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { ComposeModal } from '@/components/ComposeModal';
import { ScheduledEmailsTable } from '@/components/ScheduledEmailsTable';
import { SentEmailsTable } from '@/components/SentEmailsTable';
import { FailedEmailsTable } from '@/components/FailedEmailsTable';
import { DataTable, Column } from '@/components/DataTable';
import { apiFetch, getSlackConnectUrl } from '@/lib/api';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  Send,
  ShieldCheck,
  Zap,
  Layers,
} from 'lucide-react';

/**
 * ============================================================================
 * MAIN DASHBOARD PAGE (app/dashboard/page.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Core user dashboard for managing and inspecting all email queue operations.
 * - Coordinates state between tabs ('scheduled', 'sent', 'failed').
 * - Runs periodic background polling (every 5 seconds) for real-time queue metrics.
 * - Manages live full-text search across subject, body, and recipients via Elasticsearch.
 * - Handles Slack workspace OAuth connection and status reporting.
 * - Coordinates the "Schedule Campaign" ComposeModal dialog.
 * 
 * 💡 Hinglish Crux:
 * Ye frontend ka main dashboard controller hai. Yaha top stats cards (Scheduled, Sent, Failed)
 * har 5 second me auto-refresh hote hain, tabs switch hote hain, live search execute hoti hai,
 * aur naya email campaign schedule karne ke liye modal popup manage hota hai.
 * 
 * COMPONENT LIFECYCLE & DATA FLOW:
 * 1. On Mount:
 *    - `fetchMetrics()` queries backend for scheduled, sent, and failed job counts.
 *    - `checkSlackStatus()` calls `/api/slack/status` to display the Slack badge.
 * 2. Tab Navigation:
 *    - Switching tabs alters `activeTab`, dynamically mounting the corresponding table.
 * 3. Search:
 *    - As the user types into the header search input, `executeSearch()` calls
 *      `/api/emails/search?q=...&status=...` and renders filtered results.
 * 4. Scheduling Campaign:
 *    - Clicking "Schedule Campaign" opens `ComposeModal`. On submit, success toast
 *      appears and metrics auto-refresh.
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

export default function DashboardPage() {
  // Navigation & Tab State
  const [activeTab, setActiveTab] = useState<'scheduled' | 'sent' | 'failed'>('scheduled');
  
  // Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<EmailJobItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Modal & Toast UI State
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  // Slack Integration State
  const [slackConnected, setSlackConnected] = useState(false);
  const [slackTeamName, setSlackTeamName] = useState<string | null>(null);

  // Live Metrics State (Cards on top of dashboard)
  const [metrics, setMetrics] = useState({
    scheduledCount: 0,
    sentCount: 0,
    failedCount: 0,
  });

  /**
   * fetchMetrics()
   * 
   * TASK / PURPOSE:
   * Concurrently queries backend email endpoints to tally count of scheduled, sent, and failed jobs.
   * 
   * 💡 Hinglish Crux (Data Flow & Work):
   * Backend se Scheduled, Sent aur Failed emails ka count ek sath (Promise.all se) mangata hai
   * aur top dashboard cards me update karta hai. Har 5 second me interval se auto-run hota hai.
   * 
   * WHEN REQUEST REACHES HERE:
   * Called on initial mount and every 5 seconds via setInterval.
   * 
   * HOW IT GENERATES DATA:
   * Issues `Promise.all` fetching `/api/emails?status=...&limit=1` for all 3 statuses.
   * Updates `metrics` state hook to trigger React re-render.
   */
  const fetchMetrics = useCallback(async () => {
    try {
      const [schedData, sentData, failData] = await Promise.all([
        apiFetch('/api/emails?status=scheduled&limit=1'),
        apiFetch('/api/emails?status=sent&limit=1'),
        apiFetch('/api/emails?status=failed&limit=1'),
      ]);
      setMetrics({
        scheduledCount: schedData.pagination?.total ?? schedData.totalCount ?? (schedData.data?.length || 0),
        sentCount: sentData.pagination?.total ?? sentData.totalCount ?? (sentData.data?.length || 0),
        failedCount: failData.pagination?.total ?? failData.totalCount ?? (failData.data?.length || 0),
      });
    } catch (err) {
      // silent fetch failure for metrics
    }
  }, []);

  // Poll metrics every 5 seconds
  useEffect(() => {
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 5000);
    return () => clearInterval(interval);
  }, [fetchMetrics]);

  /**
   * handleComposeSuccess()
   * 💡 Hinglish Crux: Jab user naya batch schedule kar leta hai, ye function green toast dikhata hai aur counters refresh karta hai.
   */
  const handleComposeSuccess = (count: number) => {
    setToastMessage(`Successfully scheduled ${count} email job(s)!`);
    fetchMetrics(); // Refresh live counters
    setTimeout(() => {
      setToastMessage(null);
    }, 5000);
  };

  /**
   * handleFetchError()
   * 💡 Hinglish Crux: Kisi bhi API call me problem aane par 5 second ke liye red error notification popup karta hai.
   */
  const handleFetchError = (err: Error) => {
    setToastError(`Error: ${err.message || 'An unexpected error occurred'}`);
    setTimeout(() => {
      setToastError(null);
    }, 5000);
  };

  /**
   * executeSearch()
   * 
   * TASK / PURPOSE:
   * Executes full-text search against the backend `/api/emails/search` endpoint.
   * 
   * 💡 Hinglish Crux (Data Flow & Work):
   * User jaise hi header search bar me keyword likhta hai ya tab switch karta hai,
   * ye backend ke `/api/emails/search` endpoint se matching emails fetch karke table me dikhata hai.
   * 
   * WHEN REQUEST REACHES HERE:
   * Called whenever `searchQuery` or `activeTab` changes.
   */
  const executeSearch = useCallback(async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const json = await apiFetch<{ data?: EmailJobItem[] }>(
        `/api/emails/search?q=${encodeURIComponent(searchQuery)}&status=${activeTab}`
      );
      setSearchResults(json.data || []);
    } catch (err: any) {
      handleFetchError(err);
    } finally {
      setIsSearching(false);
    }
  }, [searchQuery, activeTab]);

  /**
   * checkSlackStatus()
   * 💡 Hinglish Crux: Backend `/api/slack/status` se check karta hai ki user ka Slack connected hai ya nahi taaki green badge render ho.
   */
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
      setToastMessage('Slack connected. Rate-limit alerts will go to your channel.');
      setTimeout(() => setToastMessage(null), 5000);
    } else if (slackResult === 'denied') {
      handleFetchError(new Error('Slack was not connected because access was not approved.'));
    } else {
      handleFetchError(new Error('Slack could not be connected. Try Connect Slack again.'));
    }
    params.delete('slack');
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
  }, []);

  useEffect(() => {
    executeSearch();
  }, [executeSearch]);

  /**
   * handleConnectSlack()
   * 💡 Hinglish Crux: "Connect Slack" button click par browser ko backend OAuth URL `/auth/slack/start` pe redirect karta hai.
   */
  const handleConnectSlack = async () => {
    try {
      window.location.href = await getSlackConnectUrl();
    } catch (err: any) {
      handleFetchError(err);
    }
  };

  const searchColumns: Column<EmailJobItem>[] = [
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
      header: 'Timestamp',
      render: (row) => (
        <span className="text-[#627289]">
          {new Date(row.sentAt || row.scheduledAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-semibold border ${
            row.status === 'SCHEDULED'
              ? 'bg-[#6e2a7e]/10 text-[#6e2a7e] border-[#6e2a7e]/20'
              : row.status === 'SENT'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {row.status === 'SCHEDULED' && <Clock className="h-3 w-3" />}
          {row.status === 'SENT' && <CheckCircle2 className="h-3 w-3" />}
          {row.status === 'FAILED' && <AlertCircle className="h-3 w-3" />}
          {row.status}
        </span>
      ),
    },
  ];

  return (
    <DashboardLayout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onComposeClick={() => setIsComposeOpen(true)}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      slackConnected={slackConnected}
      slackTeamName={slackTeamName}
      onConnectSlack={handleConnectSlack}
    >
      <div className="space-y-6">
        
        {/* Real Analytical Stats Cards Bar (Fills empty dashboard space) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          
          {/* Stat 1: Scheduled Queue */}
          <div
            onClick={() => setActiveTab('scheduled')}
            className={`cursor-pointer rounded-2xl border p-4 transition-all ${
              activeTab === 'scheduled'
                ? 'border-[#6e2a7e] bg-[#ffffff] shadow-md ring-1 ring-[#6e2a7e]'
                : 'border-[#e2deea] bg-[#ffffff] hover:border-[#6e2a7e]/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#627289]">Scheduled Queue</span>
              <div className="rounded-lg bg-[#6e2a7e]/10 p-2 text-[#6e2a7e]">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-[#23456c]">{metrics.scheduledCount}</span>
              <span className="text-[11px] font-semibold text-[#6e2a7e]">Pending Jobs</span>
            </div>
          </div>

          {/* Stat 2: Sent History */}
          <div
            onClick={() => setActiveTab('sent')}
            className={`cursor-pointer rounded-2xl border p-4 transition-all ${
              activeTab === 'sent'
                ? 'border-[#6e2a7e] bg-[#ffffff] shadow-md ring-1 ring-[#6e2a7e]'
                : 'border-[#e2deea] bg-[#ffffff] hover:border-[#6e2a7e]/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#627289]">Delivered History</span>
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                <Send className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-[#23456c]">{metrics.sentCount}</span>
              <span className="text-[11px] font-semibold text-emerald-700">Dispatched</span>
            </div>
          </div>

          {/* Stat 3: Failed Logs */}
          <div
            onClick={() => setActiveTab('failed')}
            className={`cursor-pointer rounded-2xl border p-4 transition-all ${
              activeTab === 'failed'
                ? 'border-rose-500 bg-[#ffffff] shadow-md ring-1 ring-rose-500'
                : 'border-[#e2deea] bg-[#ffffff] hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#627289]">Failed Jobs</span>
              <div className="rounded-lg bg-rose-50 p-2 text-rose-700">
                <AlertCircle className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-[#23456c]">{metrics.failedCount}</span>
              <span className="text-[11px] font-semibold text-rose-700">Needs Review</span>
            </div>
          </div>

          {/* Stat 4: Hourly Sender Rate Cap */}
          <div className="rounded-2xl border border-[#e2deea] bg-[#ffffff] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#627289]">Sender Throttling Rate</span>
              <div className="rounded-lg bg-[#5e80c4]/10 p-2 text-[#5e80c4]">
                <Zap className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-[#23456c]">100 <span className="text-xs font-normal text-[#627289]">/ hr</span></span>
              <span className="text-[11px] font-semibold text-[#5e80c4]">Concurrency: 5</span>
            </div>
          </div>
        </div>

        {/* Table Control Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold capitalize text-[#23456c] flex items-center gap-2">
              {activeTab === 'scheduled' && <Clock className="h-5 w-5 text-[#6e2a7e]" />}
              {activeTab === 'sent' && <CheckCircle2 className="h-5 w-5 text-emerald-600" />}
              {activeTab === 'failed' && <AlertCircle className="h-5 w-5 text-rose-600" />}
              <span>{activeTab} Email Jobs</span>
            </h2>
            <p className="text-xs text-[#627289] mt-0.5">
              {searchQuery ? `Filter query: "${searchQuery}"` : `Displaying active items in ${activeTab} queue`}
            </p>
          </div>
        </div>

        {/* Main Table View */}
        {searchQuery.trim() !== '' ? (
          <DataTable
            columns={searchColumns}
            rows={searchResults}
            isLoading={isSearching}
            emptyMessage={`No email jobs match "${searchQuery}".`}
          />
        ) : activeTab === 'scheduled' ? (
          <ScheduledEmailsTable onError={handleFetchError} />
        ) : activeTab === 'sent' ? (
          <SentEmailsTable onError={handleFetchError} />
        ) : (
          <FailedEmailsTable onError={handleFetchError} />
        )}
      </div>

      {/* Toast Success Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-xl border border-emerald-300 bg-[#ffffff] px-4 py-3 text-xs font-semibold text-emerald-800 shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 rounded-md p-1 text-[#627289] hover:bg-[#c7bcd3]/40 hover:text-[#23456c]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Toast Error Notification */}
      {toastError && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-xl border border-rose-300 bg-[#ffffff] px-4 py-3 text-xs font-semibold text-rose-800 shadow-lg">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{toastError}</span>
          <button
            onClick={() => setToastError(null)}
            className="ml-2 rounded-md p-1 text-[#627289] hover:bg-[#c7bcd3]/40 hover:text-[#23456c]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Compose Email Modal */}
      <ComposeModal
        isOpen={isComposeOpen}
        onClose={() => setIsComposeOpen(false)}
        onSuccess={handleComposeSuccess}
        onError={(errMsg) => handleFetchError(new Error(errMsg))}
      />
    </DashboardLayout>
  );
}
