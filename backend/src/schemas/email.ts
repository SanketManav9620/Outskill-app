import { z } from 'zod';
import { EmailJobStatus } from '@prisma/client';

/**
 * ============================================================================
 * EMAIL REQUEST VALIDATION SCHEMAS (schemas/email.ts)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Uses Zod to define runtime schema validation rules for API request bodies and queries.
 * - Prevents malformed, incomplete, or unsafe input from ever touching database queries.
 * - Automatically transforms string types (e.g. ISO date strings to JS Date objects,
 *   and query string numbers to integers).
 * 
 * 💡 Hinglish Crux:
 * Ye file Zod library use karke request data (single email, batch schedule, search/pagination query)
 * ko validate karti hai. Agar koi galat email format ya invalid data bhejta hai toh DB query se pehle hi 400 error de deti hai.
 * 
 * WHY ZOD IN PRODUCTION / INTERVIEWS?
 * - Static TypeScript types are erased at runtime during compilation.
 * - Zod provides RUNTIME type validation: if an attacker or buggy client sends
 *   invalid data (like an invalid email or negative delay), Zod intercepts it immediately.
 * - `z.infer<typeof schema>` generates exact TypeScript types without duplicate code.
 */

/**
 * Past start-time guard
 * A time more than a few minutes in the past would make every email in the batch fire
 * immediately (the queue delay becomes 0). That is how a timezone mistake in the browser
 * once turned "in 1 minute" into "5½ hours ago". A small grace window allows for clock
 * drift and the time it takes to click Schedule.
 * 💡 Hinglish Crux: Past time aaya to poora batch turant chala jata. Isliye 5 minute se
 * zyada purana time 400 error ke sath reject hota hai.
 */
const PAST_GRACE_MS = 5 * 60 * 1000;
const notInThePast = (date: Date) => date.getTime() >= Date.now() - PAST_GRACE_MS;
const PAST_TIME_MESSAGE = (field: string) =>
  `${field} is in the past. Choose a time from now on (times are sent in UTC ISO 8601, e.g. 2026-12-08T09:30:00.000Z).`;

/**
 * Single Email Creation Schema
 * Validates payload for POST /api/emails
 * 💡 Hinglish Crux: Ek email schedule karne ka data validation (subject, body, recipient, scheduledAt).
 */
export const createEmailSchema = z.object({
  subject: z.string().min(1, 'Subject is required'),
  body: z.string().min(1, 'Body is required'),
  recipientEmail: z.string().email('Invalid recipient email address'),
  // Optional: when omitted, the user's own default sender is used (see routes/email.ts resolveSender)
  senderId: z.string().trim().min(1, 'Sender ID cannot be empty').optional(),
  scheduledAt: z
    .string()
    .datetime({ message: 'scheduledAt must be a valid ISO 8601 date string' })
    .or(z.date())
    .transform((val) => new Date(val)) // Parse into a JavaScript Date instance
    .refine(notInThePast, { message: PAST_TIME_MESSAGE('scheduledAt') }),
});

export type CreateEmailInput = z.infer<typeof createEmailSchema>;

/**
 * Batch Email Scheduling Schema
 * Validates payload for POST /api/emails/schedule-batch
 * 💡 Hinglish Crux: Multiple recipients ko staggered delay ke sath batch email schedule karne ka data validation.
 */
export const scheduleBatchEmailSchema = z.object({
  subject: z.string().min(1, 'Subject is required'),
  body: z.string().min(1, 'Body is required'),
  // Optional: when omitted, the user's own default sender is used (see routes/email.ts resolveSender)
  senderId: z.string().trim().min(1, 'Sender ID cannot be empty').optional(),
  recipients: z
    .array(z.string().email('Invalid email in recipients'))
    .min(1, 'At least one recipient is required'),
  startTime: z
    .string()
    .datetime({ message: 'startTime must be a valid ISO 8601 date string' })
    .or(z.date())
    .transform((val) => new Date(val))
    .refine(notInThePast, { message: PAST_TIME_MESSAGE('startTime') }),
  delaySeconds: z.number().min(0, 'delaySeconds must be non-negative').default(0),
  hourlyLimit: z.number().optional(),
});

export type ScheduleBatchEmailInput = z.infer<typeof scheduleBatchEmailSchema>;

/**
 * Email Query Schema
 * Validates URL query string parameters for GET /api/emails?status=...&page=...&limit=...
 * 💡 Hinglish Crux: Dashboard tables ke pagination (page, limit) aur status filter ko sanitize aur cap karta hai.
 */
export const getEmailsQuerySchema = z.object({
  status: z
    .enum(['scheduled', 'sent', 'failed'])
    .optional()
    .transform((val) => {
      if (!val) return undefined;
      switch (val) {
        case 'scheduled':
          return EmailJobStatus.SCHEDULED;
        case 'sent':
          return EmailJobStatus.SENT;
        case 'failed':
          return EmailJobStatus.FAILED;
      }
    }),
  // Safe pagination: guarantees page >= 1
  page: z
    .string()
    .optional()
    .default('1')
    .transform((val) => Math.max(1, parseInt(val, 10) || 1)),
  // Safe limit: caps between 1 and 100 to prevent denial of service (DoS) memory exhaustion
  limit: z
    .string()
    .optional()
    .default('10')
    .transform((val) => Math.min(100, Math.max(1, parseInt(val, 10) || 10))),
});

export type GetEmailsQueryInput = z.infer<typeof getEmailsQuerySchema>;

