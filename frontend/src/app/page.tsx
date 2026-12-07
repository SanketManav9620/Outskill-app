import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Young_Serif, Schibsted_Grotesk } from 'next/font/google';
import DispatchBoard from '@/components/landing/DispatchBoard';
import './landing.css';

/**
 * ============================================================================
 * LANDING / MARKETING HOMEPAGE (frontend/src/app/page.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Publicly accessible landing page for Outskill Mailer.
 * - Top navigation with "Sign in" (`/login`) and "Open dashboard" (`/dashboard`).
 * - Hero with a live, illustrative dispatch board (components/landing/DispatchBoard.tsx).
 * - Explains the flow (compose -> recipients -> timing -> track), the features
 *   (per-sender hourly limits, retries, Slack alerts, search, restart safety),
 *   and the stack underneath.
 * - Styles live in `app/landing.css` (all classes prefixed `ld-` so they never
 *   clash with the dashboard's Tailwind styles).
 *
 * 💡 Hinglish Crux (Data Flow & Work):
 * Ye application ka public landing page hai. Yaha koi backend call nahi hota.
 * Upar nav me "Sign in" aur "Open dashboard" buttons hain. Hero me ek chhota sa demo
 * board hai jo dikhata hai ki emails queue me kaise move hote hain. Neeche steps,
 * features aur tech stack samjhaye gaye hain.
 */

export const metadata: Metadata = {
  title: 'Outskill Mailer: schedule emails that leave on time',
  description:
    'Schedule one email or thousands, space them out, keep every sender under its hourly limit, and track every send.',
};

const display = Young_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--ld-font-display',
  display: 'swap',
});

const text = Schibsted_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--ld-font-text',
  display: 'swap',
});

const STEPS = [
  {
    title: 'Write the email',
    body: 'Add a subject and message, then choose which of your sender accounts it goes out from.',
  },
  {
    title: 'Add your recipients',
    body: 'Paste addresses or upload a CSV or TXT file. Invalid addresses are caught before anything is scheduled.',
  },
  {
    title: 'Pick when and how fast',
    body: 'Set a start time and the gap between each email. A thousand emails can trickle out over the afternoon.',
  },
  {
    title: 'Watch them leave',
    body: 'Scheduled, Sent and Failed tabs refresh every five seconds, so you always know where each email is.',
  },
];

const FEATURES = [
  {
    title: 'Retries before it gives up',
    body: 'If a send fails, it is tried again up to three times, waiting a little longer each time. Only then is it marked failed.',
  },
  {
    title: 'A heads-up in Slack',
    body: 'Connect your workspace once. When a sender hits its hourly limit, your channel hears about it straight away.',
  },
  {
    title: 'Find any email in an instant',
    body: 'Search by recipient, subject or text. Typos are forgiven, and results come back as you type.',
  },
  {
    title: 'Nothing lost on a restart',
    body: 'Every scheduled email is saved before it is queued. If the server restarts, anything missing is put back in line.',
  },
];

const STACK = [
  { name: 'Next.js 14', role: 'The dashboard you work in' },
  { name: 'Express + TypeScript', role: 'The API that checks and saves every request' },
  { name: 'BullMQ on Redis', role: 'The timed queue and the per-sender counter' },
  { name: 'PostgreSQL + Prisma', role: 'The record of every email and sender' },
  { name: 'Elasticsearch', role: 'Search across everything you have sent' },
  { name: 'Gmail API, Resend, SMTP', role: 'Three ways to actually deliver the mail' },
];

function Postmark({ className }: { className?: string }) {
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

export default function Home() {
  return (
    <div className={`ld-root ${display.variable} ${text.variable}`}>
      <a href="#main" className="ld-skip">
        Skip to content
      </a>

      {/* ── Navigation ─────────────────────────────────────────── */}
      <header className="ld-nav">
        <div className="ld-wrap ld-nav-inner">
          <Link href="/" className="ld-brand" aria-label="Outskill Mailer home">
            <Postmark className="ld-brand-mark" />
            <span>Outskill Mailer</span>
          </Link>

          <nav aria-label="Page sections" className="ld-nav-links">
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="#stack">Under the hood</a>
          </nav>

          <div className="ld-nav-actions">
            <Link href="/login" className="ld-btn ld-btn-quiet">
              Sign in
            </Link>
            <Link href="/dashboard" className="ld-btn ld-btn-primary">
              Open dashboard
            </Link>
          </div>
        </div>
      </header>

      <main id="main">
        {/* ── Hero ─────────────────────────────────────────────── */}
        <section className="ld-hero">
          <div className="ld-wrap ld-hero-grid">
            <div className="ld-hero-copy">
              <h1 className="ld-h1">Line up your emails. They leave on time.</h1>
              <p className="ld-lede">
                Outskill Mailer sends one email or ten thousand at the moment you choose. It spaces
                them out, keeps every sender under its hourly limit, and retries anything that
                doesn&apos;t get through.
              </p>
              <div className="ld-hero-actions">
                <Link href="/dashboard" className="ld-btn ld-btn-primary ld-btn-lg">
                  Open dashboard
                </Link>
                <Link href="/login" className="ld-btn ld-btn-outline ld-btn-lg">
                  Sign in with Google
                </Link>
              </div>
              <p className="ld-hero-note">
                One Google sign-in, and your queue, sent history and failures are all in one place.
              </p>
            </div>

            <div className="ld-hero-visual">
              <DispatchBoard />
            </div>
          </div>

          <div className="ld-wrap">
            <dl className="ld-ledger">
              <div>
                <dt>100 an hour</dt>
                <dd>Default limit per sender, so inboxes stay in good standing</dd>
              </div>
              <div>
                <dt>3 retries</dt>
                <dd>With growing waits, before an email is marked failed</dd>
              </div>
              <div>
                <dt>Every 5 seconds</dt>
                <dd>Your dashboard refreshes on its own</dd>
              </div>
              <div>
                <dt>Restart-safe</dt>
                <dd>Scheduled emails are put back in line after a reboot</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* ── How it works (a real sequence, so numbered) ──────── */}
        <section id="how" className="ld-section">
          <div className="ld-wrap">
            <div className="ld-section-head">
              <h2 className="ld-h2">From draft to delivered in four steps</h2>
              <p className="ld-section-lede">
                Everything happens in one compose window. Once you schedule, you can close the tab.
                The emails go out without you.
              </p>
            </div>

            <ol className="ld-route">
              {STEPS.map((s, i) => (
                <li key={s.title} className="ld-stop">
                  <span className="ld-stop-mark" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3 className="ld-h3">{s.title}</h3>
                  <p>{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Features ─────────────────────────────────────────── */}
        <section id="features" className="ld-section ld-section-paper">
          <div className="ld-wrap ld-feature-grid">
            <article className="ld-feature-lead">
              <h2 className="ld-h2">Send at volume without getting flagged</h2>
              <p>
                Email providers get suspicious when one address sends too much too fast. Outskill
                Mailer counts every send per sender, per hour. When a sender reaches its limit, the
                rest of the batch waits for the next hour instead of bouncing.
              </p>
              <div className="ld-senders" aria-label="Example: three senders sharing one campaign">
                {[
                  { name: 'billing@', used: 100 },
                  { name: 'hello@', used: 64 },
                  { name: 'team@', used: 18 },
                ].map((s) => (
                  <div key={s.name} className="ld-sender">
                    <span className="ld-sender-name">{s.name}</span>
                    <span className="ld-sender-track">
                      <span
                        className={`ld-sender-fill ${s.used >= 100 ? 'is-full' : ''}`}
                        style={{ width: `${s.used}%` }}
                      />
                    </span>
                    <span className="ld-sender-count">
                      {s.used >= 100 ? 'Waiting for next hour' : `${s.used} of 100`}
                    </span>
                  </div>
                ))}
              </div>
              <p className="ld-feature-foot">
                Spread a big campaign across several sender accounts and each one keeps its own
                count.
              </p>
            </article>

            <dl className="ld-feature-list">
              {FEATURES.map((f) => (
                <div key={f.title} className="ld-feature-item">
                  <dt className="ld-h3">{f.title}</dt>
                  <dd>{f.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ── Under the hood (the darker band) ─────────────────── */}
        <section id="stack" className="ld-section ld-ink">
          <div className="ld-wrap ld-stack-grid">
            <div>
              <h2 className="ld-h2">Built so a send never blocks a click</h2>
              <p className="ld-section-lede">
                The dashboard and the sending happen in separate processes. Scheduling returns
                instantly, while a background worker does the slow part of talking to mail servers.
              </p>
            </div>
            <ul className="ld-stack">
              {STACK.map((s) => (
                <li key={s.name}>
                  <span className="ld-stack-name">{s.name}</span>
                  <span className="ld-stack-role">{s.role}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── Closing call to action ───────────────────────────── */}
        <section className="ld-section ld-close">
          <div className="ld-wrap ld-close-inner">
            <Postmark className="ld-close-mark" />
            <h2 className="ld-h2 ld-close-title">Schedule your first batch</h2>
            <p className="ld-section-lede">
              Sign in, pick a sender, drop in a list, and choose a time. That&apos;s the whole
              setup.
            </p>
            <div className="ld-hero-actions ld-close-actions">
              <Link href="/dashboard" className="ld-btn ld-btn-primary ld-btn-lg">
                Open dashboard
              </Link>
              <Link href="/login" className="ld-btn ld-btn-outline ld-btn-lg">
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="ld-footer">
        <div className="ld-wrap ld-footer-inner">
          <span className="ld-brand ld-brand-small">
            <Postmark className="ld-brand-mark" />
            Outskill Mailer
          </span>
          <nav aria-label="Footer" className="ld-footer-links">
            <Link href="/login">Sign in</Link>
            <Link href="/dashboard">Dashboard</Link>
            <a href="#how">How it works</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
