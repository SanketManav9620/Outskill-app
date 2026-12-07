'use client';

import React, { useEffect, useState } from 'react';

/**
 * ============================================================================
 * LANDING HERO: LIVE DISPATCH BOARD (components/landing/DispatchBoard.tsx)
 * ============================================================================
 * A purely illustrative, client-side simulation of the real queue:
 * rows move Scheduled -> Sending -> Sent, the sender's hourly counter fills up,
 * and when the cap is reached the next row is pushed to the next hour window
 * (mirrors worker.ts rate limiting + moveToDelayed behaviour).
 *
 * 💡 Hinglish Crux:
 * Ye sirf ek demo animation hai (backend call nahi hota). Ye dikhata hai ki queue me
 * emails kaise "Scheduled" se "Sending" aur phir "Sent" hote hain, aur hourly limit
 * bharne par agla email next hour me shift ho jata hai.
 */

type Status = 'scheduled' | 'sending' | 'sent' | 'held';

interface Row {
  time: string;
  to: string;
  subject: string;
  status: Status;
}

const INITIAL: Row[] = [
  { time: '09:00:00', to: 'priya@northwind.io', subject: 'Your March invoice', status: 'sent' },
  { time: '09:00:30', to: 'dan@harbor.co', subject: 'Your March invoice', status: 'sent' },
  { time: '09:01:00', to: 'mei@lumen.app', subject: 'Your March invoice', status: 'sending' },
  {
    time: '09:01:30',
    to: 'oscar@fieldnotes.dev',
    subject: 'Your March invoice',
    status: 'scheduled',
  },
  { time: '09:02:00', to: 'ana@corvid.studio', subject: 'Your March invoice', status: 'scheduled' },
  { time: '09:02:30', to: 'sam@quarry.works', subject: 'Your March invoice', status: 'scheduled' },
];

const LABEL: Record<Status, string> = {
  scheduled: 'Scheduled',
  sending: 'Sending',
  sent: 'Sent',
  held: 'Next hour',
};

const CAP = 100;
// Starts just under the cap so the last email visibly gets pushed to the next hour
const START_COUNT = 97;
// Ticks to linger on the finished board before replaying
const PAUSE_TICKS = 3;

function advance(rows: Row[], count: number): { rows: Row[]; count: number } {
  const next = rows.map((r) => ({ ...r }));
  let c = count;
  const sendingIdx = next.findIndex((r) => r.status === 'sending');
  if (sendingIdx !== -1) {
    next[sendingIdx].status = 'sent';
    c += 1;
  }
  const waitingIdx = next.findIndex((r) => r.status === 'scheduled');
  if (waitingIdx !== -1) {
    next[waitingIdx].status = c >= CAP ? 'held' : 'sending';
  }
  return { rows: next, count: c };
}

export default function DispatchBoard() {
  const [rows, setRows] = useState<Row[]>(INITIAL);
  const [count, setCount] = useState(START_COUNT);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;

    let state = { rows: INITIAL, count: START_COUNT };
    let paused = 0;
    const id = window.setInterval(() => {
      const done = state.rows.every((r) => r.status === 'sent' || r.status === 'held');
      if (done && paused < PAUSE_TICKS) {
        paused += 1;
        return;
      }
      paused = 0;
      state = done ? { rows: INITIAL, count: START_COUNT } : advance(state.rows, state.count);
      setRows(state.rows);
      setCount(state.count);
    }, 1600);
    return () => window.clearInterval(id);
  }, []);

  const pct = Math.min(100, (count / CAP) * 100);
  const capped = count >= CAP;

  return (
    <figure
      className="ld-board"
      aria-label="Illustration: a batch of emails moving through the send queue"
    >
      <div className="ld-board-head">
        <div>
          <p className="ld-board-title">March invoices</p>
          <p className="ld-board-sub">From billing@outskill.co, one every 30 seconds</p>
        </div>
        <span className="ld-board-live" aria-hidden="true">
          <span className="ld-pulse" /> Live
        </span>
      </div>

      <table className="ld-board-table">
        <thead>
          <tr>
            <th scope="col">Leaves at</th>
            <th scope="col">To</th>
            <th scope="col" className="ld-col-status">
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.to} data-status={r.status}>
              <td className="ld-time">{r.time}</td>
              <td className="ld-to">
                <span>{r.to}</span>
              </td>
              <td className="ld-col-status">
                <span className={`ld-chip ld-chip-${r.status}`}>{LABEL[r.status]}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ld-meter">
        <div className="ld-meter-row">
          <span>Sent by this sender this hour</span>
          <span className="ld-meter-count">
            {count} of {CAP}
          </span>
        </div>
        <div className="ld-meter-track" role="presentation">
          <div
            className={`ld-meter-fill ${capped ? 'is-capped' : ''}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="ld-meter-note" aria-live="polite">
          {capped
            ? 'Hourly limit reached. The rest wait for the next hour, and Slack gets a heads-up.'
            : 'Each sender stays under its hourly limit automatically.'}
        </p>
      </div>
    </figure>
  );
}
