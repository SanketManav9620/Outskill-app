/**
 * ============================================================================
 * PAST START-TIME GUARD TEST (scripts/testStartTime.ts)
 * ============================================================================
 * Run: npm run test:starttime   (no database or Redis needed)
 *
 * The compose form once sent "1 minute from now" as UTC, which in India (UTC+5:30)
 * meant 5½ hours ago, so the queue delay became 0 and the whole batch went out at once.
 * The schemas now reject times more than 5 minutes in the past. This checks both
 * the batch (startTime) and single (scheduledAt) schemas.
 *
 * 💡 Hinglish Crux: Ye script check karti hai ki purana (past) time reject ho, aur
 * thoda sa (1 minute) purana ya future time accept ho.
 */
import assert from 'node:assert/strict';
import { createEmailSchema, scheduleBatchEmailSchema } from '../src/schemas/email';

const at = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

const batch = (offsetMs: number) =>
  scheduleBatchEmailSchema.safeParse({
    subject: 'Hi',
    body: 'Hello',
    recipients: ['a@example.com'],
    delaySeconds: 0,
    startTime: at(offsetMs),
  });

const single = (offsetMs: number) =>
  createEmailSchema.safeParse({
    subject: 'Hi',
    body: 'Hello',
    recipientEmail: 'a@example.com',
    scheduledAt: at(offsetMs),
  });

const cases: [string, ReturnType<typeof batch> | ReturnType<typeof single>, boolean][] = [
  ['batch, 5½ hours ago (the old India bug)', batch(-5.5 * HOUR), false],
  ['batch, 10 minutes ago', batch(-10 * MIN), false],
  ['batch, 1 minute ago (within grace)', batch(-1 * MIN), true],
  ['batch, 1 minute from now', batch(1 * MIN), true],
  ['batch, no senderId (uses default sender)', batch(1 * MIN), true],
  ['single, 2 hours ago', single(-2 * HOUR), false],
  ['single, 1 hour from now', single(1 * HOUR), true],
];

for (const [label, result, shouldPass] of cases) {
  const verdict = result.success ? 'accepted' : `rejected (${result.error.errors[0]?.message})`;
  assert.equal(
    result.success,
    shouldPass,
    `${label}: expected ${shouldPass ? 'accept' : 'reject'}, got ${verdict}`,
  );
  console.log(`  ✓ ${label}: ${verdict}`);
}

console.log('\nAll start-time checks passed.');
