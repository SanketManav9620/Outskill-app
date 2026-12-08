'use client';

import React, { useState, useRef, useEffect } from 'react';
import Papa from 'papaparse';
import { apiFetch } from '@/lib/api';
import { X, Upload, AlertCircle, Trash2 } from 'lucide-react';
import { formatWhen } from './EmailCells';

/**
 * ============================================================================
 * COMPOSE & BATCH SCHEDULE MODAL COMPONENT (components/ComposeModal.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Interactive modal dialog to compose and dispatch email campaigns.
 * - Supports batch recipient importing via CSV or TXT file uploads (via `papaparse`).
 * - Performs client-side regex email validation, separating valid emails from invalid lines.
 * - Allows manual email list entry (comma/newline separated).
 * - Exposes campaign scheduling options:
 *     1. Start Time (`startTime`): scheduled timestamp.
 *     2. Stagger Delay (`delaySeconds`): delay between consecutive emails.
 *     3. Hourly Rate Limit (`hourlyLimit`): sender throttling ceiling.
 * - Submits payload to POST `/api/emails/schedule-batch`.
 * - Fires `onSuccess(count)` to trigger metrics refresh and close modal.
 *
 * 💡 Hinglish Crux:
 * Ye email campaign banane ka popup modal hai. Yaha user subject/body likh sakta hai,
 * CSV/TXT file upload karke recipients import kar sakta hai, aur har email ke beech
 * kitne seconds ka gap (stagger delay) chahiye wo select karke backend ko bhej sakta hai.
 */

export interface ComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (count: number) => void;
  onError?: (errorMsg: string) => void;
}

// RFC 5322 compliant email regex for client-side sanity checking
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Start-time helpers
 *
 * A `datetime-local` input shows and returns the user's LOCAL wall-clock time
 * ("2026-12-08T14:30", no timezone). The old default used `toISOString()`, which is
 * UTC, so in India (UTC+5:30) "1 minute from now" showed up as 5½ hours ago and the
 * whole batch was sent immediately.
 *
 * 💡 Hinglish Crux: `toISOString()` UTC time deta hai, par date input local time samajhta
 * hai. Isliye India me default time 5.5 ghante peeche dikh raha tha. Ab local time se
 * value banate hain.
 */
const pad = (n: number) => String(n).padStart(2, '0');

/** Formats a Date as the local "YYYY-MM-DDTHH:mm" string a datetime-local input expects. */
function toLocalInputValue(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** One minute from now, on the minute, in local time. */
function defaultStartTime(): string {
  const d = new Date(Date.now() + 60_000);
  d.setSeconds(0, 0);
  return toLocalInputValue(d);
}

// A start time this far in the past is still accepted (the user took a moment to click)
const PAST_GRACE_MS = 60_000;

// Default per-sender hourly limit on the server (MAX_EMAILS_PER_HOUR_PER_SENDER)
const DEFAULT_HOURLY_LIMIT = 100;

function userTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'your local time';
  } catch {
    return 'your local time';
  }
}

export function ComposeModal({ isOpen, onClose, onSuccess, onError }: ComposeModalProps) {
  // Form Input States
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [senderId, setSenderId] = useState('');
  // Local wall-clock time, default 1 minute from now (see toLocalInputValue above)
  const [startTime, setStartTime] = useState(defaultStartTime);
  const [delaySeconds, setDelaySeconds] = useState(2);
  // The real limit is the server's MAX_EMAILS_PER_HOUR_PER_SENDER (default 100); the API ignores this value
  const hourlyLimit = DEFAULT_HOURLY_LIMIT;

  // Recipient Processing States
  const [validEmails, setValidEmails] = useState<string[]>([]);
  const [invalidRows, setInvalidRows] = useState<string[]>([]);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');

  // UI Status States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Escape closes the window; the page behind does not scroll while it is open
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, loading, onClose]);

  // The modal stays mounted while the dashboard is open, so a default chosen at page load
  // goes stale. Each time it opens, move a start time that has already passed to "now + 1 min".
  useEffect(() => {
    if (!isOpen) return;
    setStartTime((current) => {
      const parsed = new Date(current).getTime();
      return Number.isNaN(parsed) || parsed < Date.now() ? defaultStartTime() : current;
    });
  }, [isOpen]);

  // Guard: If modal is not open, render nothing to save DOM resources
  if (!isOpen) return null;

  /**
   * processEmailList()
   *
   * TASK / PURPOSE:
   * Takes a raw array of email strings, validates each against EMAIL_REGEX,
   * deduplicates entries, and separates them into `validEmails` and `invalidRows`.
   *
   * 💡 Hinglish Crux (Data Flow & Work):
   * Raw emails ko regex se check karta hai. Valid emails ko deduplicate karke
   * `validEmails` state me store karta hai aur invalid lines ko `invalidRows` me taaki user ko alert dikhe.
   */
  const processEmailList = (rawList: string[]) => {
    const valid: string[] = [];
    const invalid: string[] = [];

    rawList.forEach((item) => {
      const trimmed = item.trim();
      if (!trimmed) return;

      if (EMAIL_REGEX.test(trimmed)) {
        if (!valid.includes(trimmed)) {
          valid.push(trimmed);
        }
      } else {
        if (!invalid.includes(trimmed)) {
          invalid.push(trimmed);
        }
      }
    });

    setValidEmails((prev) => Array.from(new Set([...prev, ...valid])));
    setInvalidRows((prev) => Array.from(new Set([...prev, ...invalid])));
  };

  /**
   * handleFileUpload()
   *
   * TASK / PURPOSE:
   * Handles user file selection for .csv or .txt files.
   * Uses Papa.parse for structured CSV matrices, or FileReader for plain text lines.
   *
   * 💡 Hinglish Crux (Data Flow & Work):
   * User jab computer se CSV ya TXT file choose karta hai, ye function PapaParse library
   * se file read karke emails nikalta hai aur `processEmailList` ko bhej deta hai.
   */
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so choosing the same file again still triggers a change
    e.target.value = '';
    if (file) processFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const processFile = (file: File) => {
    setUploadedFileName(file.name);
    setError(null);

    const isCsv = file.name.endsWith('.csv');

    if (isCsv) {
      // Parse CSV asynchronously using Papaparse
      Papa.parse(file, {
        complete: (results) => {
          const rawEntries: string[] = [];
          results.data.forEach((row: any) => {
            if (Array.isArray(row)) {
              row.forEach((cell) => {
                if (typeof cell === 'string') rawEntries.push(cell);
              });
            } else if (typeof row === 'string') {
              rawEntries.push(row);
            }
          });
          processEmailList(rawEntries);
        },
        error: (err) => {
          const msg = `Failed to parse CSV file: ${err.message}`;
          setError(msg);
          if (onError) onError(msg);
        },
      });
    } else {
      // Read plain text file line by line
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        if (content) {
          const lines = content.split(/\r?\n/);
          processEmailList(lines);
        }
      };
      reader.readAsText(file);
    }
  };

  /**
   * handleAddManualEmails()
   * 💡 Hinglish Crux: User ke hath se type kiye comma/newline-separated emails ko parse karke list me jodta hai.
   */
  const handleAddManualEmails = () => {
    if (!manualInput.trim()) return;
    const entries = manualInput.split(/[\n,;]/);
    processEmailList(entries);
    setManualInput('');
  };

  /**
   * handleRemoveInvalidRows()
   * 💡 Hinglish Crux: Preview list me se invalid/malformed email addresses ko clear kar deta hai.
   */
  const handleRemoveInvalidRows = () => {
    setInvalidRows([]);
  };

  /**
   * handleSubmit()
   *
   * TASK / PURPOSE:
   * Submits the campaign payload to the backend REST API (`POST /api/emails/schedule-batch`).
   *
   * 💡 Hinglish Crux (Data Flow & Work):
   * Final submit button click par pura form data (subject, body, senderId, valid recipients,
   * startTime, delaySeconds) backend API ko bhejta hai. Success par modal band karke dashboard refresh karta hai.
   *
   * CONTROL FLOW:
   * 1. Validates that at least 1 valid recipient email is queued.
   * 2. Sets loading state and issues HTTP POST fetch request with the signed-in user's token.
   * 3. On success (HTTP 201):
   *    - Clears all form fields.
   *    - Invokes `onSuccess(count)` callback to alert the parent dashboard.
   *    - Closes modal via `onClose()`.
   * 4. On error: displays friendly error message.
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validEmails.length === 0) {
      const msg = 'Please add or upload at least one valid recipient email address.';
      setError(msg);
      if (onError) onError(msg);
      return;
    }

    // "YYYY-MM-DDTHH:mm" without a timezone is parsed as LOCAL time, which is what the user picked
    const startDate = new Date(startTime);
    if (Number.isNaN(startDate.getTime())) {
      setError('Pick a start date and time.');
      return;
    }
    if (startDate.getTime() < Date.now() - PAST_GRACE_MS) {
      setError(
        `That start time (${startDate.toLocaleString()}) has already passed. Pick a time from now on.`,
      );
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const trimmedSenderId = senderId.trim();
      const responseData = await apiFetch('/api/emails/schedule-batch', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          body,
          // Left empty → the backend uses this user's own default sender
          ...(trimmedSenderId ? { senderId: trimmedSenderId } : {}),
          recipients: validEmails,
          startTime: startDate.toISOString(), // converted to UTC only here, for the API
          delaySeconds: Number(delaySeconds),
          hourlyLimit: Number(hourlyLimit),
        }),
      });

      const count = responseData.count || validEmails.length;

      // Reset form state
      setSubject('');
      setBody('');
      setValidEmails([]);
      setInvalidRows([]);
      setUploadedFileName(null);
      setStartTime(defaultStartTime());

      onSuccess(count);
      onClose();
    } catch (err: any) {
      const errMsg = err.message || 'An unexpected error occurred during batch scheduling';
      setError(errMsg);
      if (onError) onError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  // Plain-language summary of what will happen, shown above the Schedule button
  const recipientCount = validEmails.length;
  const plannedStart = new Date(startTime);
  let summary: string | null = null;
  if (recipientCount > 0 && !Number.isNaN(plannedStart.getTime())) {
    const gapMs = (recipientCount - 1) * Math.max(0, Number(delaySeconds) || 0) * 1000;
    const limitMs = Math.floor((recipientCount - 1) / hourlyLimit) * 3_600_000;
    const last = new Date(plannedStart.getTime() + Math.max(gapMs, limitMs));
    const sender = senderId.trim() ? `sender “${senderId.trim()}”` : 'your default sender';
    const firstText = formatWhen(plannedStart);
    const lastText = formatWhen(last);
    const gap = Math.max(0, Number(delaySeconds) || 0);
    if (recipientCount === 1) {
      summary = `1 email from ${sender}, leaving ${firstText}.`;
    } else if (firstText === lastText) {
      summary = `${recipientCount} emails from ${sender}, all leaving ${firstText}${
        gap > 0 ? `, ${gap} second${gap === 1 ? '' : 's'} apart` : ''
      }.`;
    } else {
      summary = `${recipientCount} emails from ${sender}. The first leaves ${firstText}, the last around ${lastText}${
        limitMs > gapMs ? ' (spread out by the hourly limit)' : ''
      }.`;
    }
  }

  const field =
    'w-full rounded-xl border border-kraft bg-paper/60 px-3.5 py-2.5 text-[15px] text-ink placeholder:text-ink-soft/70 focus:border-plum focus:bg-slip focus:outline-none focus:ring-2 focus:ring-plum/20';
  const label = 'mb-1.5 block text-sm font-semibold text-ink';
  const step = 'font-display text-lg text-ink';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 backdrop-blur-sm sm:items-center"
      onMouseDown={(e) => {
        // Clicking the dimmed backdrop closes the window (not while sending)
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compose-title"
        className="relative my-8 w-full max-w-2xl overflow-hidden rounded-2xl border border-kraft bg-slip text-ink shadow-paper"
      >
        {/* Envelope edge, same as the landing page board */}
        <div
          className="h-1.5 w-full opacity-85"
          style={{
            background:
              'repeating-linear-gradient(-45deg,#6e2a7e 0 10px,#f3ebd9 10px 16px,#1f2b45 16px 26px,#f3ebd9 26px 32px)',
          }}
          aria-hidden="true"
        />

        <div className="flex items-start justify-between gap-4 px-6 pb-4 pt-5 sm:px-8">
          <div>
            <h2 id="compose-title" className="font-display text-2xl text-ink">
              New email
            </h2>
            <p className="mt-1 text-[15px] text-ink-soft">
              Write it once, add who it goes to, and pick when it leaves.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 rounded-full p-2 text-ink-soft transition-colors hover:bg-ink/10 hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="divide-y divide-kraft/50 border-t border-kraft/60">
          {/* 1. Message */}
          <fieldset className="space-y-4 px-6 py-5 sm:px-8">
            <legend className="sr-only">Message</legend>
            <p className={step} aria-hidden="true">
              Message
            </p>
            <div>
              <label htmlFor="compose-subject" className={label}>
                Subject
              </label>
              <input
                id="compose-subject"
                type="text"
                required
                autoFocus
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Your March invoice"
                className={field}
              />
            </div>
            <div>
              <label htmlFor="compose-body" className={label}>
                Message
              </label>
              <textarea
                id="compose-body"
                required
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Hi there, your invoice for March is ready…"
                className={`${field} resize-y leading-relaxed`}
              />
            </div>
            <div>
              <label htmlFor="compose-sender" className={label}>
                Send from <span className="font-normal text-ink-soft">(optional)</span>
              </label>
              <input
                id="compose-sender"
                type="text"
                value={senderId}
                onChange={(e) => setSenderId(e.target.value)}
                placeholder="Your default sender"
                aria-describedby="compose-sender-hint"
                className={field}
              />
              <p id="compose-sender-hint" className="mt-1.5 text-[13px] text-ink-soft">
                Leave empty to use your own default sender. Each sender has its own hourly limit.
              </p>
            </div>
          </fieldset>

          {/* 2. Recipients */}
          <fieldset className="space-y-4 px-6 py-5 sm:px-8">
            <legend className="sr-only">Recipients</legend>
            <div className="flex items-baseline justify-between gap-3">
              <p className={step} aria-hidden="true">
                Recipients
              </p>
              <span
                id="detected-count-badge"
                className={`text-sm font-semibold ${recipientCount > 0 ? 'text-sent' : 'text-ink-soft'}`}
                aria-live="polite"
              >
                {recipientCount > 0
                  ? `${recipientCount} address${recipientCount === 1 ? '' : 'es'} ready`
                  : 'None added yet'}
              </span>
            </div>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed px-4 py-6 text-center transition-colors ${
                isDragging ? 'border-plum bg-plum/5' : 'border-kraft bg-paper/40 hover:bg-paper/70'
              }`}
            >
              <Upload className="h-5 w-5 text-plum" aria-hidden="true" />
              <span className="text-[15px] font-semibold text-ink">
                {uploadedFileName
                  ? `Loaded ${uploadedFileName}`
                  : 'Drop a CSV or TXT file, or click to choose'}
              </span>
              <span className="text-[13px] text-ink-soft">
                Every email address in the file is picked up
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            <div>
              <label htmlFor="compose-paste" className={label}>
                Or paste addresses
              </label>
              <div className="flex gap-2">
                <input
                  id="compose-paste"
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddManualEmails();
                    }
                  }}
                  placeholder="priya@example.com, dan@example.com"
                  className={field}
                />
                <button
                  type="button"
                  onClick={handleAddManualEmails}
                  className="shrink-0 rounded-xl border-[1.5px] border-ink px-4 text-sm font-semibold text-ink transition-colors hover:bg-ink hover:text-slip"
                >
                  Add
                </button>
              </div>
            </div>

            {recipientCount > 0 && (
              <p className="text-[13px] leading-relaxed text-ink-soft">
                {validEmails.slice(0, 4).join(', ')}
                {recipientCount > 4 ? ` and ${recipientCount - 4} more` : ''}
                <button
                  type="button"
                  onClick={() => {
                    setValidEmails([]);
                    setUploadedFileName(null);
                  }}
                  className="ml-2 font-semibold text-plum underline-offset-4 hover:underline"
                >
                  Clear all
                </button>
              </p>
            )}

            {invalidRows.length > 0 && (
              <div className="rounded-xl border border-held/40 bg-held/10 p-3.5 text-sm text-ink">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-held" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">
                        {invalidRows.length} entr
                        {invalidRows.length === 1 ? 'y isn’t' : 'ies aren’t'} a valid email and will
                        be skipped
                      </p>
                      <p className="mt-0.5 break-all text-[13px] text-ink-soft">
                        {invalidRows.slice(0, 3).join(', ')}
                        {invalidRows.length > 3 ? ` and ${invalidRows.length - 3} more` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveInvalidRows}
                    className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-semibold text-held hover:bg-held/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </fieldset>

          {/* 3. Timing */}
          <fieldset className="space-y-4 px-6 py-5 sm:px-8">
            <legend className="sr-only">Timing</legend>
            <p className={step} aria-hidden="true">
              Timing
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="compose-start-time" className={label}>
                  First email leaves at
                </label>
                <input
                  id="compose-start-time"
                  type="datetime-local"
                  required
                  value={startTime}
                  min={toLocalInputValue(new Date())}
                  onChange={(e) => setStartTime(e.target.value)}
                  aria-describedby="compose-start-time-hint"
                  className={field}
                />
                <p id="compose-start-time-hint" className="mt-1.5 text-[13px] text-ink-soft">
                  In your time zone ({userTimeZone()})
                </p>
              </div>
              <div>
                <label htmlFor="compose-delay-seconds" className={label}>
                  Gap between emails
                </label>
                <div className="relative">
                  <input
                    id="compose-delay-seconds"
                    type="number"
                    min="0"
                    required
                    value={delaySeconds}
                    onChange={(e) => setDelaySeconds(Number(e.target.value))}
                    aria-describedby="compose-delay-hint"
                    className={`${field} pr-20`}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[15px] text-ink-soft">
                    seconds
                  </span>
                </div>
                <p id="compose-delay-hint" className="mt-1.5 text-[13px] text-ink-soft">
                  Each sender also stops at {hourlyLimit} emails an hour; the rest wait for the next
                  hour.
                </p>
              </div>
            </div>
          </fieldset>

          {/* Summary, errors and actions */}
          <div className="space-y-4 bg-paper/50 px-6 py-5 sm:px-8">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-fail/40 bg-fail/10 p-3.5 text-sm text-fail"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            <p className="text-[15px] text-ink" aria-live="polite">
              {summary ?? 'Add at least one recipient to see when your emails will leave.'}
            </p>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-5 py-2.5 text-[15px] font-semibold text-ink-soft transition-colors hover:bg-ink/10 hover:text-ink"
              >
                Cancel
              </button>
              <button
                id="submit-batch-btn"
                type="submit"
                disabled={loading || recipientCount === 0}
                className="rounded-full bg-plum px-6 py-2.5 text-[15px] font-semibold text-white shadow-lift transition-colors hover:bg-plum-deep disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                {loading
                  ? 'Scheduling…'
                  : recipientCount > 0
                    ? `Schedule ${recipientCount} email${recipientCount === 1 ? '' : 's'}`
                    : 'Schedule'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
