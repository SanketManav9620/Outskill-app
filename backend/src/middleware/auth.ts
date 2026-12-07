import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import { API_AUDIENCE, TokenUser, verifyUserToken } from '../lib/authToken';
import { AppError } from './errorHandler';

/**
 * ============================================================================
 * AUTHENTICATION MIDDLEWARE (middleware/auth.ts)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Extends the Express `Request` type to include authenticated user details (`req.user`).
 * - Reads `Authorization: Bearer <token>` and verifies the token the frontend signed
 *   for the signed-in Google user (lib/authToken.ts). Requests without a valid
 *   token get HTTP 401. There is NO fallback user any more.
 * - Creates the user row on first visit so foreign keys (senders, jobs) are valid.
 *
 * 💡 Hinglish Crux:
 * Pehle ye middleware `x-user-id` header pe bharosa karta tha, aur frontend hamesha
 * `demo-user-id` bhejta tha, isliye sab users ek hi account share kar rahe the. Ab har
 * request me signed token chahiye. Token verify hone ke baad hi `req.user` set hota hai,
 * aur saare routes `req.user.id` se hi data filter karte hain. Isliye har user ko sirf
 * apne emails, senders aur Slack dikhte hain.
 *
 * WHERE CONTROL MOVES NEXT:
 * Valid token → `next()` with `req.user` set. Missing/invalid token → 401 via errorHandler.
 */

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email?: string;
  };
}

/**
 * ensureUser()
 * Returns the user row for a verified token, creating it on the user's first request.
 * 💡 Hinglish Crux: Pehli baar aane wale user ka DB record bana deta hai (Google id ke sath).
 */
export async function ensureUser(tokenUser: TokenUser) {
  const existing = await prisma.user.findUnique({ where: { id: tokenUser.id } });
  if (existing) {
    const nameChanged = tokenUser.name && tokenUser.name !== existing.name;
    const imageChanged = tokenUser.image && tokenUser.image !== existing.avatarUrl;
    if (nameChanged || imageChanged) {
      return prisma.user.update({
        where: { id: existing.id },
        data: { name: tokenUser.name ?? existing.name, avatarUrl: tokenUser.image ?? existing.avatarUrl },
      });
    }
    return existing;
  }

  // `email` is unique: if another row already holds it, keep this user distinct with a placeholder
  const emailTaken = tokenUser.email
    ? await prisma.user.findUnique({ where: { email: tokenUser.email } })
    : null;
  const email =
    tokenUser.email && !emailTaken ? tokenUser.email : `${tokenUser.id}@users.outskill.invalid`;

  try {
    return await prisma.user.create({
      data: {
        id: tokenUser.id,
        googleId: tokenUser.id,
        email,
        name: tokenUser.name ?? null,
        avatarUrl: tokenUser.image ?? null,
      },
    });
  } catch (error) {
    // The dashboard fires several requests at once on first load; another one may have
    // created this user a moment ago. Use that row instead of failing.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const created = await prisma.user.findUnique({ where: { id: tokenUser.id } });
      if (created) return created;
    }
    throw error;
  }
}

/**
 * authMiddleware()
 *
 * HOW IT WORKS (STEP-BY-STEP):
 * 1. Reads the bearer token from the `Authorization` header.
 * 2. Verifies signature, expiry, issuer and audience (`outskill-api`).
 * 3. Ensures the user row exists (first visit creates it).
 * 4. Sets `req.user = { id, email }` and calls `next()`.
 */
export async function authMiddleware(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';

  if (!token) {
    next(new AppError('Sign in to continue: no access token was sent.', 401, 'UNAUTHORIZED'));
    return;
  }

  let tokenUser: TokenUser;
  try {
    tokenUser = await verifyUserToken(token, API_AUDIENCE);
  } catch {
    next(new AppError('Your session has expired or is invalid. Sign in again.', 401, 'UNAUTHORIZED'));
    return;
  }

  try {
    const user = await ensureUser(tokenUser);
    req.user = { id: user.id, email: user.email };
    next();
  } catch (error) {
    next(error);
  }
}
