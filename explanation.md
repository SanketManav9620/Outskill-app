# Outskill Mailer — Complete Project Guide & Codebase Navigation (`explanation.md`)

Welcome to **Outskill Mailer**! This document is designed to give you a complete, clear, and beginner-friendly walkthrough of the entire project (both frontend and backend). It maps out every file, every folder, every API endpoint, and traces how data moves through the entire system from the moment a user clicks a button to the database and back.

---

## 1. Overall System Architecture & Data Flow

Outskill Mailer is a decoupled monorepo:
1. **Frontend (`frontend/`)**: Built with **Next.js 14 (App Router)**, **React 18**, and **Tailwind CSS**. It provides an interactive dashboard to compose batch email campaigns, monitor live queues, and search email logs.
2. **Backend API (`backend/`)**: Built with **Express.js**, **Node.js**, and **TypeScript**. It validates user requests, writes initial jobs to PostgreSQL, and pushes delayed jobs into a Redis queue.
3. **Queue & Worker Engine**: **BullMQ** running on **Redis 7**. A dedicated background worker consumes jobs independently from HTTP traffic, enforces hourly rate limits, and delivers emails via SMTP or HTTPS REST APIs.
4. **Primary Database**: **PostgreSQL 16** managed via **Prisma ORM**, storing users, senders, email jobs, and Slack integrations.
5. **Search Engine**: **Elasticsearch 8.11**, indexing email logs for sub-15ms BM25 full-text fuzzy search.

```mermaid
flowchart TD
    subgraph Client["Frontend Client (Browser)"]
        UI["Next.js 14 Dashboard UI (Port 3000)"]
        SWR["SWR Auto-Polling Hook (Every 5s)"]
        Compose["ComposeModal (CSV / Batch Recipient Import)"]
    end

    subgraph BackendAPI["Backend REST API Server (Port 5000)"]
        AuthMid["authMiddleware (Verifies signed user token & upserts user)"]
        EmailRoutes["routes/email.ts (Batch, Single, Search, List)"]
        SlackRoutes["routes/slack.ts (OAuth v2 Start, Callback, Status)"]
        Zod["schemas/email.ts (Zod Validation)"]
    end

    subgraph Storage["Databases & Caches"]
        PG[("PostgreSQL 16 (Prisma ORM)")]
        Redis[("Redis 7.0 (BullMQ & Rate Limiter)")]
        ES[("Elasticsearch 8.11 (BM25 Search)")]
    end

    subgraph WorkerDaemon["Standalone Background Worker Daemon (worker.ts)"]
        WorkerProc["BullMQ Worker (email-send queue)"]
        RateLimit["Per-Sender Hourly Rate Limiter (Raw Redis INCR/EXPIRE)"]
        Reconcile["Startup Reconciliation Routine (reconcileScheduledJobs)"]
    end

    subgraph External["External Services & Transports"]
        SMTP["Nodemailer (Ethereal Fake SMTP Sandbox)"]
        Gmail["Gmail REST API (Port 443 HTTPS)"]
        Resend["Resend API (Port 443 HTTPS)"]
        Slack["Slack Webhook Alerts"]
    end

    Compose -->|POST /api/emails/schedule-batch| AuthMid
    SWR -->|GET /api/emails?status=...| AuthMid
    UI -->|GET /api/emails/search?q=...| AuthMid
    AuthMid --> Zod --> EmailRoutes

    EmailRoutes -->|1. Insert SCHEDULED rows| PG
    EmailRoutes -->|2. Add delayed job email-id| Redis
    EmailRoutes -->|3. Upsert document| ES

    Reconcile -.->|On Boot: Re-enqueue missing jobs| Redis
    Redis -->|Pulls delayed jobs| WorkerProc
    WorkerProc --> RateLimit
    RateLimit -->|Exceeded: Postpone job via moveToDelayed| Redis
    RateLimit -->|Exceeded: Trigger Alert| Slack
    RateLimit -->|Allowed: Send Email| SMTP
    RateLimit -->|Allowed: Fallback| Gmail
    RateLimit -->|Allowed: Fallback| Resend
    WorkerProc -->|Update status = SENT / FAILED| PG
    WorkerProc -->|Update document status| ES
```

---

## 2. Actual Project Folder Structure

This is the exact structure of your workspace without renaming or omitting any meaningful directories or files:

```text
outskill/
├── package.json                         # Root monorepo workspace configuration (workspaces: backend, frontend)
├── package-lock.json                    # Monorepo dependency lockfile
├── docker-compose.yml                   # Docker orchestration (PostgreSQL 16, Redis 7, Elasticsearch 8.11)
├── README.md                            # Comprehensive setup & project guide
├── flow.md                              # Detailed technical changelog and architecture document
├── execution.md                         # Deployment, local environment comparison, and port guide
├── ARCHITECTURE_AND_FOLDER_GUIDE.md     # Architecture documentation
├── explanation.md                       # This beginner-friendly navigation and understanding guide
│
├── backend/                             # Express.js + TypeScript Backend Service
│   ├── package.json                     # Backend scripts and dependencies
│   ├── tsconfig.json                    # TypeScript compiler configuration for backend
│   ├── .eslintrc.json                   # ESLint linting rules
│   ├── .prettierrc                      # Prettier code formatting rules
│   ├── .env                             # Local environment variables (DB URLs, Redis, SMTP, OAuth)
│   ├── .env.example                     # Example template for backend environment variables
│   │
│   ├── prisma/                          # Database Schema & Migrations
│   │   ├── schema.prisma                # PostgreSQL models: User, Sender, EmailJob, SlackIntegration
│   │   └── migrations/                  # Generated SQL migration history
│   │       └── 20260908145000_init_models/migration.sql
│   │
│   ├── src/                             # Backend Source Code
│   │   ├── index.ts                     # Express server entrypoint, Bull Board mount, global middlewares
│   │   ├── worker.ts                    # Standalone BullMQ worker, rate limiting, startup reconciliation
│   │   ├── env.ts                       # Fail-fast environment variable validation with Zod
│   │   │
│   │   ├── lib/                         # Shared Service Clients & Utilities
│   │   │   ├── prisma.ts                # PrismaClient singleton instance
│   │   │   ├── queue.ts                 # Redis connection client & BullMQ "email-send" queue instance
│   │   │   ├── elasticsearch.ts         # Elasticsearch client, index creation, document indexing
│   │   │   ├── mailer.ts                # Nodemailer SMTP transport, Gmail REST API, Resend HTTPS fallback
│   │   │   └── slack.ts                 # Slack rate-limit webhook notification helper
│   │   │
│   │   ├── middleware/                  # Express Middlewares
│   │   │   ├── auth.ts                  # Verifies the per-user Bearer token from the frontend & creates the user on first visit
│   │   │   ├── basicAuth.ts             # HTTP Basic Auth protecting Bull Board UI (/admin/queues)
│   │   │   └── errorHandler.ts          # Centralized error handler & asyncHandler wrapper
│   │   │
│   │   ├── routes/                      # Express Route Controllers
│   │   │   ├── email.ts                 # /api/emails endpoints (batch, single, search, list, reset)
│   │   │   └── slack.ts                 # Slack OAuth v2 endpoints (start, callback, status)
│   │   │
│   │   └── schemas/                     # Runtime Validation Schemas
│   │       └── email.ts                 # Zod schemas for request body & query string validation
│   │
│   └── scripts/                         # Standalone Execution & Test Scripts
│       ├── createEtherealAccount.ts     # Generates fresh Ethereal Mail sandbox SMTP credentials
│       ├── loadTest.ts                  # 1000-email load test script across 3 senders
│       ├── testBatchSchedule.ts         # Verifies batch email scheduling & staggered delay calculations
│       ├── testElasticsearch.ts         # Verifies Elasticsearch indexing & multi_match full-text search
│       ├── testErrorHandler.ts          # Verifies centralized error handling & unhandled rejection safety
│       ├── testRateLimit.ts             # Verifies Redis atomic per-sender hourly rate limiting
│       └── testSlackNotification.ts     # Verifies Slack webhook alert formatting & mock fetch dispatch
│
└── frontend/                            # Next.js 14 App Router Frontend Service
    ├── package.json                     # Frontend scripts and dependencies
    ├── tsconfig.json                    # TypeScript compiler configuration for frontend
    ├── next.config.mjs                  # Next.js build and runtime configuration
    ├── tailwind.config.ts               # Tailwind CSS theme customization
    ├── postcss.config.js                # PostCSS plugins configuration
    ├── .eslintrc.json                   # ESLint configuration for Next.js
    ├── .prettierrc                      # Prettier code formatting rules
    ├── .env.local                       # Local frontend environment variables (API URL, NextAuth secrets)
    ├── .env.example                     # Example template for frontend environment variables
    │
    └── src/                             # Frontend Source Code
        ├── middleware.ts                # NextAuth Edge route protection middleware (/dashboard)
        │
        ├── app/                         # Next.js 14 App Router Pages & API Routes
        │   ├── globals.css              # Global Tailwind CSS styles and font definitions
        │   ├── layout.tsx               # Root HTML layout shell wrapping all pages inside Providers
        │   ├── page.tsx                 # Public marketing landing page
        │   ├── login/page.tsx           # Authentication page with "Sign in with Google" button
        │   ├── dashboard/page.tsx       # Main interactive dashboard (metrics, tabs, search, modal state)
        │   └── api/auth/[...nextauth]/route.ts # NextAuth dynamic OAuth endpoints handler
        │
        ├── components/                  # Reusable UI Components
        │   ├── Providers.tsx            # Client component wrapping React tree with SessionProvider
        │   ├── DashboardLayout.tsx      # Dashboard shell (header, search bar, profile, tab navigation)
        │   ├── ComposeModal.tsx         # Campaign modal (CSV/TXT upload, manual input, stagger delay)
        │   ├── DataTable.tsx            # Generic table viewer with animated skeletons and empty states
        │   ├── ScheduledEmailsTable.tsx # SWR table auto-refreshing pending/scheduled jobs every 5s
        │   ├── SentEmailsTable.tsx      # SWR table auto-refreshing delivered jobs every 5s
        │   └── FailedEmailsTable.tsx    # SWR table displaying failed jobs and exact error messages
        │
        └── lib/                         # Frontend Utilities & Configurations
            ├── auth.ts                  # NextAuth options (Google Provider, JWT session strategy)
            └── api.ts                   # Base backend URL retriever with trailing slash sanitizer
```

---

## 3. Purpose of Every Folder & Source File

### Root Files
* [`package.json`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/package.json): Root configuration defining the npm monorepo workspaces (`backend`, `frontend`) and orchestrator scripts (`npm run dev:backend`, `npm run dev:frontend`, etc.).
* [`docker-compose.yml`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/docker-compose.yml): Spins up 3 persistent Docker containers: PostgreSQL (port 5432), Redis (port 6379), and Elasticsearch (port 9200) with health checks.
* [`README.md`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/README.md): Setup instructions, architecture overview, and testing instructions.
* [`flow.md`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/flow.md): Deep-dive document recording all phases of implementation and data flows.
* [`execution.md`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/execution.md): Port mapping, local environment comparison, and production deployment guide.

### Backend Source Files (`backend/src/`)
* [`backend/src/index.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/index.ts): Express server entrypoint. Configures CORS, JSON parsing, health probes (`/healthz`), mounts Bull Board UI at `/admin/queues`, mounts email and Slack routes, and initializes the Elasticsearch index.
* [`backend/src/worker.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/worker.ts): Dedicated background worker daemon. Consumes BullMQ `"email-send"` jobs, executes startup DB reconciliation, enforces hourly rate limits on Redis, sends emails, and retries failures.
* [`backend/src/env.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/env.ts): Validates all required environment variables on boot using Zod to fail fast if any setting is missing.
* [`backend/src/lib/prisma.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/prisma.ts): Singleton connection instance of `PrismaClient` preserving connection pools across reloads.
* [`backend/src/lib/queue.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/queue.ts): Configures the Redis connection (`maxRetriesPerRequest: null`) and initializes the BullMQ `"email-send"` queue with 3-attempt exponential backoff.
* [`backend/src/lib/elasticsearch.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/elasticsearch.ts): Initializes Elasticsearch client, creates typed field mappings (`ensureEmailsIndex`), and syncs email jobs (`indexEmailJob`).
* [`backend/src/lib/mailer.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/mailer.ts): Multi-transport email dispatcher supporting Nodemailer SMTP, Gmail REST API (Port 443), and Resend HTTPS REST API.
* [`backend/src/lib/slack.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/slack.ts): Dispatches formatted Slack markdown webhook notifications when a sender reaches their hourly rate limit.
* [`backend/src/middleware/auth.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/middleware/auth.ts): Verifies the `Authorization: Bearer` token the frontend signs for the signed-in Google user ([`lib/authToken.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/authToken.ts)), creates the user record on first visit, and attaches `req.user`. Missing or invalid tokens get HTTP 401.
* [`backend/src/middleware/basicAuth.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/middleware/basicAuth.ts): Protects the Bull Board queue dashboard (`/admin/queues`) using HTTP Basic Authentication.
* [`backend/src/middleware/errorHandler.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/middleware/errorHandler.ts): Centralized Express error handler returning `{ error: { message, code } }` and the `asyncHandler` higher-order wrapper.
* [`backend/src/routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts): REST endpoints to schedule batch emails with stagger delays, schedule single emails, reset Redis queue keys, search via Elasticsearch with DB fallback, and fetch paginated status lists.
* [`backend/src/routes/slack.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/slack.ts): Handles Slack OAuth v2 flow (initiates authorization, exchanges code for permanent incoming webhook, and checks connection status).
* [`backend/src/schemas/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/schemas/email.ts): Zod validation schemas for email scheduling bodies and pagination query strings.

### Frontend Source Files (`frontend/src/`)
* [`frontend/src/middleware.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/middleware.ts): Edge middleware protecting all `/dashboard/*` routes, redirecting unauthenticated visitors to `/login`.
* [`frontend/src/app/layout.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/layout.tsx): Root layout wrapping all pages with global styles and context providers.
* [`frontend/src/app/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/page.tsx): Public landing page with marketing cards and links to `/dashboard` and `/login`.
* [`frontend/src/app/login/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/login/page.tsx): Login page triggering Google OAuth sign-in and redirecting authenticated users to the dashboard.
* [`frontend/src/app/dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx): Main dashboard page coordinating live metric polling, active tab switching, Elasticsearch queries, and modal states.
* [`frontend/src/app/api/auth/[...nextauth]/route.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/api/auth/%5B...nextauth%5D/route.ts): NextAuth dynamic catch-all route handler for Google OAuth authentication and session management.
* [`frontend/src/components/Providers.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/Providers.tsx): Client boundary component injecting NextAuth's `SessionProvider`.
* [`frontend/src/components/DashboardLayout.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/DashboardLayout.tsx): Dashboard chrome layout with navigation header, search bar, profile info, logout, and tab buttons.
* [`frontend/src/components/ComposeModal.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/ComposeModal.tsx): Modal dialog supporting CSV/TXT drag-and-drop parsing, email regex validation, and staggered campaign dispatching.
* [`frontend/src/components/DataTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/DataTable.tsx): Reusable tabular data component with animated pulse skeletons and empty-state placeholders.
* [`frontend/src/components/ScheduledEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/ScheduledEmailsTable.tsx): SWR table auto-refreshing pending/scheduled jobs every 5 seconds.
* [`frontend/src/components/SentEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/SentEmailsTable.tsx): SWR table auto-refreshing delivered email records every 5 seconds.
* [`frontend/src/components/FailedEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/FailedEmailsTable.tsx): SWR table displaying permanently failed jobs with exact error reasons.
* [`frontend/src/lib/auth.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/lib/auth.ts): NextAuth configuration options defining the Google OAuth provider and JWT session strategies.
* [`frontend/src/lib/api.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/lib/api.ts): Utility returning the sanitized backend API URL without trailing slashes.

---

## 4. Frontend Pages, Routes & Connected Components

| Route URL | Page File Location | Rendered Components | Purpose & Connection |
| :--- | :--- | :--- | :--- |
| **`/`** | [`frontend/src/app/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/page.tsx) | `Link`, `Send`, `Zap`, `Bell`, `Clock` (Lucide Icons) | Public landing page explaining system features and providing direct links to `/dashboard` and `/login`. |
| **`/login`** | [`frontend/src/app/login/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/login/page.tsx) | NextAuth `signIn('google')`, `useSession()`, `useRouter()` | Authentication page. If already authenticated, forwards user to `/dashboard`; otherwise renders "Sign in with Google" button. |
| **`/dashboard`** | [`frontend/src/app/dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx) | `<DashboardLayout />`, `<ComposeModal />`, `<ScheduledEmailsTable />`, `<SentEmailsTable />`, `<FailedEmailsTable />`, `<DataTable />` | The primary operational dashboard. Manages active tabs, metrics auto-polling every 5 seconds, live Elasticsearch search, and campaign scheduling. |
| **`/api/auth/*`** | [`frontend/src/app/api/auth/[...nextauth]/route.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/api/auth/%5B...nextauth%5D/route.ts) | NextAuth handler | Handles NextAuth internal OAuth callbacks, sessions, and cookie encryption. |

---

## 5. Major Features & Detailed End-to-End Traces

### Feature 1: Batch Email Campaign Scheduling with Stagger Delays

* **What it does**: Allows users to paste multiple recipient emails or upload a CSV/TXT file, configure a delay (e.g. 5 seconds), and schedule a batch. Each recipient receives the email staggered at $T + (i \times \text{delaySeconds})$.
* **Files involved**:
  - Frontend: [`ComposeModal.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/ComposeModal.tsx), [`dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx)
  - Backend: [`routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts), [`schemas/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/schemas/email.ts), [`lib/queue.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/queue.ts), [`lib/elasticsearch.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/elasticsearch.ts)

```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser
    participant Modal as ComposeModal.tsx
    participant Dash as dashboard/page.tsx
    participant Route as routes/email.ts (POST /schedule-batch)
    participant DB as PostgreSQL (Prisma)
    participant Redis as Redis (BullMQ Queue)
    participant ES as Elasticsearch

    User->>Modal: Uploads CSV & sets delaySeconds = 5
    Modal->>Modal: Papa.parse() extracts & validates emails via EMAIL_REGEX
    User->>Modal: Clicks "Schedule Email Campaign"
    Modal->>Route: POST /api/emails/schedule-batch { subject, body, recipients, startTime, delaySeconds }
    Route->>Route: Zod validates scheduleBatchEmailSchema
    loop For Each Recipient (i = 0, 1, 2...)
        Route->>DB: prisma.emailJob.create(status = SCHEDULED, scheduledAt = T + i * delay)
        Route->>Redis: emailQueue.add('send-email', { emailJobId }, { jobId: email-id, delay })
        Route->>DB: prisma.emailJob.update(bullJobId = job.id)
        Route->>ES: indexEmailJob()
    end
    Route-->>Modal: HTTP 201 Created { count, jobs }
    Modal->>Dash: onSuccess(count) callback
    Modal->>Modal: Closes dialog & resets form state
    Dash->>Dash: Displays green success toast notification
    Dash->>Route: fetchMetrics() runs immediately to update stat cards
```

---

### Feature 2: Asynchronous Worker Processing & 3-Attempt Exponential Retries

* **What it does**: A decoupled worker process runs in the background. When a job's scheduled delay timer expires in Redis, the worker picks it up, dispatches the email via Nodemailer/Gmail/Resend, updates status to `SENT`, or retries up to 3 times with exponential backoff if a network error occurs.
* **Files involved**:
  - Backend: [`worker.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/worker.ts), [`lib/queue.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/queue.ts), [`lib/mailer.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/mailer.ts), [`lib/elasticsearch.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/elasticsearch.ts)

```mermaid
sequenceDiagram
    autonumber
    participant Redis as Redis (Delayed Queue)
    participant Worker as worker.ts (emailWorker)
    participant Mailer as lib/mailer.ts (sendEmail)
    participant DB as PostgreSQL (Prisma)
    participant ES as Elasticsearch

    Redis->>Worker: Job timer expires; job moves to 'active'
    Worker->>DB: prisma.emailJob.findUnique({ where: { id: emailJobId } })
    Worker->>Mailer: sendEmail({ to, from, subject, html })
    
    alt Delivery Successful
        Mailer-->>Worker: SMTP 250 OK
        Worker->>DB: prisma.emailJob.update({ status: SENT, sentAt: new Date() })
        Worker->>ES: indexEmailJob(status = SENT)
    else Transient SMTP / Network Error
        Mailer-->>Worker: Throws connection timeout
        Worker->>Worker: BullMQ retries (Attempt 1: immediate, Attempt 2: 1s, Attempt 3: 2s)
        opt If 3 Attempts Exhausted
            Worker->>DB: prisma.emailJob.update({ status: FAILED, errorMessage: err.message })
            Worker->>ES: indexEmailJob(status = FAILED)
        end
    end
```

---

### Feature 3: Distributed Per-Sender Hourly Rate Limiting & Slack Alerting

* **What it does**: Ensures that no sender exceeds `MAX_EMAILS_PER_HOUR_PER_SENDER` (e.g. 100 emails/hour). If a sender reaches their quota, excess jobs are postponed to the next hour window via `job.moveToDelayed()` without failing, and an alert is sent to Slack.
* **Files involved**:
  - Backend: [`worker.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/worker.ts), [`lib/slack.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/slack.ts), [`lib/queue.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/queue.ts)

```mermaid
sequenceDiagram
    autonumber
    participant Worker as worker.ts
    participant Redis as Redis (Raw Atomic Store)
    participant Slack as lib/slack.ts (notifySlackRateLimitHit)
    participant SlackAPI as Slack Incoming Webhook
    participant BullMQ as BullMQ Job Instance

    Worker->>Redis: INCR ratelimit:senderId:YYYY-MM-DDTHH
    alt First email in hour window (count === 1)
        Worker->>Redis: EXPIRE ratelimit:senderId:YYYY-MM-DDTHH 3600
    end

    alt Current Count > MAX_EMAILS_PER_HOUR (Throttled)
        Worker->>Redis: DECR ratelimit:senderId:YYYY-MM-DDTHH (Rollback)
        Worker->>Slack: notifySlackRateLimitHit(senderId, sentCount, limit)
        Slack->>SlackAPI: HTTP POST incomingWebhookUrl { markdown alert }
        Worker->>BullMQ: job.moveToDelayed(nextHourWindowTimestamp)
        Note over Worker,BullMQ: Job status remains SCHEDULED in DB; stays delayed in Redis!
    else Current Count <= Limit (Permitted)
        Worker->>Worker: Proceed to dispatch email via Nodemailer
    end
```

---

### Feature 4: Zero-Data-Loss Startup Reconciliation Routine

* **What it does**: Guarantees that if Redis crashes or is flushed, all pending scheduled email jobs are recovered from PostgreSQL and re-enqueued on worker startup without creating duplicates.
* **Files involved**:
  - Backend: [`worker.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/worker.ts) (`reconcileScheduledJobs`), [`lib/queue.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/queue.ts), [`lib/prisma.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/prisma.ts)

* **Step-by-step trace**:
  1. Worker daemon starts (`npm run worker` or server boot in [`backend/src/index.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/index.ts)).
  2. Calls `reconcileScheduledJobs()`.
  3. Queries PostgreSQL: `prisma.emailJob.findMany({ where: { status: 'SCHEDULED' } })`.
  4. For each record, checks Redis: `emailQueue.getJob("email-" + job.id)`.
  5. If already in Redis: Skips it (prevents duplicate sending).
  6. If missing from Redis: Recomputes remaining delay $\text{Math.max}(0, \text{scheduledAt} - \text{Date.now()})$ and adds it to BullMQ with deterministic ID `email-${job.id}`.

---

### Feature 5: Dual-Engine Full-Text Search with PostgreSQL Fallback

* **What it does**: Users can type keywords into the dashboard header search bar to query subject, body, or recipient. Queries run on Elasticsearch using BM25 relevance scoring. If the Elasticsearch cluster is offline, the backend automatically falls back to PostgreSQL `ILIKE` substring search.
* **Files involved**:
  - Frontend: [`dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx) (`executeSearch`), [`DashboardLayout.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/DashboardLayout.tsx)
  - Backend: [`routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts) (`GET /search`), [`lib/elasticsearch.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/elasticsearch.ts)

```mermaid
sequenceDiagram
    autonumber
    actor User as User
    participant Dash as dashboard/page.tsx
    participant Route as routes/email.ts (GET /api/emails/search)
    participant ES as Elasticsearch Cluster
    participant DB as PostgreSQL (Prisma Fallback)

    User->>Dash: Types "invoice" into search bar
    Dash->>Route: GET /api/emails/search?q=invoice&status=scheduled
    
    alt Elasticsearch is ONLINE
        Route->>ES: esClient.search({ bool: { must: multi_match, filter: [userId, status] } })
        ES-->>Route: Matching Document IDs ranked by BM25 relevance
        Route->>DB: prisma.emailJob.findMany({ where: { id: { in: ids } } })
        Route-->>Dash: Returns ordered matching jobs
    else Elasticsearch is OFFLINE / Cluster Error
        Route->>DB: prisma.emailJob.findMany({ where: { OR: [subject, body, recipient ILIKE %q%] } })
        DB-->>Route: Fallback database records
        Route-->>Dash: Returns fallback records (Search never crashes!)
    end
    Dash->>Dash: Renders filtered results in <DataTable />
```

---

## 6. Complete API Endpoint Mapping Table

| HTTP Method & Path | Frontend Calling File & Function | Backend Route Handler | Middlewares Applied | Action / Database Operation |
| :--- | :--- | :--- | :--- | :--- |
| **`POST /api/emails/schedule-batch`** | [`ComposeModal.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/ComposeModal.tsx) (`handleSubmit`) | [`routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts) | `authMiddleware`, `asyncHandler` | Staggers delays, creates `EmailJob` records in PostgreSQL, adds delayed jobs to BullMQ, and indexes into Elasticsearch. |
| **`POST /api/emails`** | Standalone API clients / scripts | [`routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts) | `authMiddleware`, `asyncHandler` | Schedules a single email job for a recipient. |
| **`POST /admin/reset-queue`** | Administrative recovery (affects every user) | [`routes/admin.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/admin.ts) | `basicAuthMiddleware`, `asyncHandler` | Flushes Redis queue keys matching `bull:email-send*` and triggers `reconcileScheduledJobs()`. |
| **`GET /api/emails/search`** | [`dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx) (`executeSearch`) | [`routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts) | `authMiddleware`, `asyncHandler` | Queries Elasticsearch using `multi_match` on subject/body/recipient; transparently falls back to PostgreSQL `ILIKE`. |
| **`GET /api/emails`** | [`ScheduledEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/ScheduledEmailsTable.tsx), [`SentEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/SentEmailsTable.tsx), [`FailedEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/FailedEmailsTable.tsx), [`dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx) | [`routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts) | `authMiddleware`, `asyncHandler` | Runs concurrent Prisma transaction `[findMany, count]` with pagination (`skip`/`take`) filtered by `status`. |
| **`GET /auth/slack/start`** | [`dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx) (`handleConnectSlack`) | [`routes/slack.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/slack.ts) | `authMiddleware`, `asyncHandler` | Redirects browser to Slack OAuth v2 authorize page. |
| **`GET /auth/slack/callback`** | Browser redirect from Slack | [`routes/slack.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/slack.ts) | `authMiddleware`, `asyncHandler` | Exchanges temporary `?code=` for access token and incoming webhook URL; upserts into `SlackIntegration`. |
| **`GET /api/slack/status`** | [`dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx) (`checkSlackStatus`) | [`routes/slack.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/slack.ts) | `authMiddleware`, `asyncHandler` | Checks whether user has an active Slack integration connected. |
| **`GET /admin/queues`** | Admin browser navigation | [`index.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/index.ts) (`serverAdapter.getRouter()`) | `basicAuthMiddleware` | Renders the live Bull Board dashboard displaying waiting, active, delayed, and completed Redis jobs. |
| **`GET /healthz`** | Container orchestrators (Docker / K8s) | [`index.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/index.ts) | None | Lightweight liveness probe returning `{ status: "ok" }`. |
| **`GET /health`** | Diagnostics / Health check | [`index.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/index.ts) | None | Returns active environment, worker concurrency, and rate limit settings. |

---

## 7. Key Architecture Concepts Categorized

### A. Authentication
* **Frontend**: NextAuth v4 in [`frontend/src/lib/auth.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/lib/auth.ts) and [`frontend/src/app/api/auth/[...nextauth]/route.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/api/auth/%5B...nextauth%5D/route.ts). Uses Google OAuth 2.0 with stateless encrypted JWT cookies.
* **Backend API**: [`backend/src/middleware/auth.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/middleware/auth.ts). Each user has their own data. The frontend route [`app/api/backend-token/route.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/api/backend-token/route.ts) signs a 1-hour HS256 token for the signed-in Google user with `API_AUTH_SECRET`; [`lib/api.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/lib/api.ts) sends it as `Authorization: Bearer` on every call; the backend verifies it with the same secret (no fallback user). "Connect Slack" passes a 2-minute token, and the user id travels through Slack inside a signed OAuth `state`. Test with `npm run test:auth -w backend`.
* **Queue Admin UI**: [`backend/src/middleware/basicAuth.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/middleware/basicAuth.ts). HTTP Basic Authentication verifying base64 credentials against `BULLBOARD_USER` and `BULLBOARD_PASS`.

### B. Database & Caching
* **PostgreSQL Schema**: Defined in [`backend/prisma/schema.prisma`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/prisma/schema.prisma). Uses UUID keys, strict foreign keys with `onDelete: Cascade`, and performance indexes (`@@index([status])`, `@@index([scheduledAt])`, `@@index([senderId, status])`).
* **Prisma Singleton**: Defined in [`backend/src/lib/prisma.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/prisma.ts) to prevent connection pool exhaustion during development hot-reloads.
* **Redis Connection**: Shared client in [`backend/src/lib/queue.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/queue.ts) configured with `maxRetriesPerRequest: null` required by BullMQ blocking commands.

### C. Error Handling & Validation
* **Zod Schemas**: Defined in [`backend/src/schemas/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/schemas/email.ts) (request validation) and [`backend/src/env.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/env.ts) (environment variables validation).
* **Centralized Middleware**: Defined in [`backend/src/middleware/errorHandler.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/middleware/errorHandler.ts). Intercepts all rejected promises via `asyncHandler` and returns uniform `{ error: { message, code } }` JSON responses.

### D. Frontend State, Polling & Context
* **Session Context**: [`frontend/src/components/Providers.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/Providers.tsx) provides `SessionProvider` to all pages.
* **SWR Polling**: [`frontend/src/components/ScheduledEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/ScheduledEmailsTable.tsx), [`SentEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/SentEmailsTable.tsx), and [`FailedEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/FailedEmailsTable.tsx) use `useSWR` with `{ refreshInterval: 5000 }` to auto-revalidate table rows without full page reloads.

---

## 8. Feature-to-File Direct Navigation Table

Use this quick reference to open and inspect the exact files for each feature:

| If you want to understand... | Open these files directly: |
| :--- | :--- |
| **How batch emails are imported, parsed & scheduled** | 1. [`frontend/src/components/ComposeModal.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/ComposeModal.tsx)<br>2. [`backend/src/routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts) (`POST /schedule-batch`)<br>3. [`backend/src/schemas/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/schemas/email.ts) |
| **How background jobs are processed, retried & sent** | 1. [`backend/src/worker.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/worker.ts)<br>2. [`backend/src/lib/mailer.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/mailer.ts)<br>3. [`backend/src/lib/queue.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/queue.ts) |
| **How rate limiting and job postponement work** | 1. [`backend/src/worker.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/worker.ts) (Step 2)<br>2. [`backend/src/lib/slack.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/slack.ts)<br>3. [`backend/scripts/testRateLimit.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/scripts/testRateLimit.ts) |
| **How jobs survive server crashes (Reconciliation)** | 1. [`backend/src/worker.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/worker.ts) (`reconcileScheduledJobs`)<br>2. [`backend/src/routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts) (`POST /reset-queue`) |
| **How full-text search and DB fallback work** | 1. [`backend/src/lib/elasticsearch.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/elasticsearch.ts)<br>2. [`backend/src/routes/email.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/email.ts) (`GET /search`)<br>3. [`frontend/src/app/dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx) (`executeSearch`) |
| **How the frontend tables auto-refresh live** | 1. [`frontend/src/components/ScheduledEmailsTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/ScheduledEmailsTable.tsx)<br>2. [`frontend/src/components/DataTable.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/DataTable.tsx)<br>3. [`frontend/src/app/dashboard/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/dashboard/page.tsx) (`fetchMetrics`) |
| **How Slack OAuth and alerts are connected** | 1. [`backend/src/routes/slack.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/routes/slack.ts)<br>2. [`backend/src/lib/slack.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/backend/src/lib/slack.ts)<br>3. [`frontend/src/components/DashboardLayout.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/components/DashboardLayout.tsx) |
| **How Google authentication and edge protection work** | 1. [`frontend/src/middleware.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/middleware.ts)<br>2. [`frontend/src/lib/auth.ts`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/lib/auth.ts)<br>3. [`frontend/src/app/login/page.tsx`](file:///c:/Users/0sank/OneDrive/Desktop/outskill/frontend/src/app/login/page.tsx) |

---

## 9. Quick Start Commands

When running the platform locally, follow this terminal sequence:

```bash
# 1. Start Infrastructure Containers (PostgreSQL, Redis, Elasticsearch)
npm run docker:up

# 2. Terminal 1: Run Express REST Backend API (Port 5000)
npm run dev:backend

# 3. Terminal 2: Run Standalone BullMQ Worker Daemon
npm run dev:worker

# 4. Terminal 3: Run Next.js 14 Frontend UI (Port 3000)
npm run dev:frontend
```

* **Frontend Dashboard**: `http://localhost:3000/dashboard`
* **Backend API**: `http://localhost:5000`
* **Bull Board Queue Admin**: `http://localhost:5000/admin/queues` *(Username: `admin`, Password: `admin123`)*

