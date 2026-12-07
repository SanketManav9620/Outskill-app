import { Router, Request, Response } from 'express';
import { EmailJobStatus } from '@prisma/client';
import prisma from '../lib/prisma';
import { redisConnection } from '../lib/queue';
import { reconcileScheduledJobs } from '../worker';
import { asyncHandler } from '../middleware/errorHandler';

/**
 * ============================================================================
 * ADMIN-ONLY OPERATIONS (routes/admin.ts)
 * ============================================================================
 * Mounted in index.ts behind `basicAuthMiddleware` (same BULLBOARD_USER /
 * BULLBOARD_PASS as the Bull Board UI at /admin/queues).
 *
 * POST /admin/reset-queue
 * Flushes stale/corrupted BullMQ queue keys from Redis and re-enqueues
 * all pending SCHEDULED jobs from PostgreSQL. This touches EVERY user's queue,
 * so it used to be wrong to expose it at /api/emails/reset-queue where any
 * signed-in user could call it.
 *
 * 💡 Hinglish Crux:
 * Agar Redis me jobs fas jayein ya keys corrupt ho jayein, toh ye endpoint Redis keys flush karke
 * PostgreSQL ke saare pending scheduled jobs ko wapas fresh queue me dal deta hai. Ye sab users ki
 * queue pe asar karta hai, isliye ab sirf admin (basic auth) hi ise chala sakta hai.
 *
 * Example:
 *   curl -X POST -u admin:<BULLBOARD_PASS> https://<backend>/admin/reset-queue
 */
const router = Router();

router.post(
  '/reset-queue',
  asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    // 1. Fetch all keys matching bull:email-send*
    const keys = await redisConnection.keys('bull:email-send*');
    if (keys.length > 0) {
      await redisConnection.del(...keys);
    }

    // 2. Clear bullJobId on all currently SCHEDULED email jobs
    await prisma.emailJob.updateMany({
      where: { status: EmailJobStatus.SCHEDULED },
      data: { bullJobId: null },
    });

    // 3. Trigger reconciliation to re-enqueue clean BullMQ jobs
    await reconcileScheduledJobs();

    res.json({
      success: true,
      message: `Cleaned ${keys.length} queue keys and re-queued pending scheduled jobs.`,
    });
  })
);

export default router;
