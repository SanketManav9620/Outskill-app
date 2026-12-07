import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { SignJWT } from 'jose';
import { authOptions } from '@/lib/auth';

/**
 * ============================================================================
 * BACKEND ACCESS TOKEN ROUTE (app/api/backend-token/route.ts)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Runs on the Next.js server only (the secret never reaches the browser).
 * - Reads the signed-in user's NextAuth session.
 * - Returns a short-lived HS256 JWT that proves to the Express backend WHO the
 *   user is. The backend verifies it with the same `API_AUTH_SECRET`.
 *
 * TOKEN KINDS:
 * - default:          audience `outskill-api`, valid 1 hour, sent as
 *                     `Authorization: Bearer <token>` on every API call.
 * - ?purpose=slack:   audience `outskill-slack-connect`, valid 2 minutes, put in
 *                     the "Connect Slack" redirect URL (a browser redirect cannot
 *                     carry headers), so it is kept very short-lived.
 *
 * 💡 Hinglish Crux:
 * Pehle har request `x-user-id: demo-user-id` bhejti thi, isliye sab users ka data
 * ek hi account me ja raha tha. Ab ye route login session se asli Google user nikalta hai
 * aur ek signed token banata hai. Backend us token ko verify karke hi user pehchanta hai,
 * isliye koi bhi kisi aur ka data nahi dekh sakta.
 */

export const dynamic = 'force-dynamic';

const ISSUER = 'outskill-frontend';
const API_AUDIENCE = 'outskill-api';
const SLACK_CONNECT_AUDIENCE = 'outskill-slack-connect';

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  const user = session?.user as
    { id?: string; email?: string | null; name?: string | null; image?: string | null } | undefined;

  if (!user?.id) {
    return NextResponse.json(
      { error: { message: 'You need to sign in first.', code: 'UNAUTHORIZED' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const secret = process.env.API_AUTH_SECRET;
  if (!secret) {
    return NextResponse.json(
      {
        error: {
          message: 'API_AUTH_SECRET is not set on the frontend server.',
          code: 'MISCONFIGURED',
        },
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const purpose = new URL(request.url).searchParams.get('purpose');
  const isSlack = purpose === 'slack';
  const ttlSeconds = isSlack ? 120 : 3600;

  const token = await new SignJWT({
    email: user.email ?? undefined,
    name: user.name ?? undefined,
    picture: user.image ?? undefined,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id)
    .setIssuer(ISSUER)
    .setAudience(isSlack ? SLACK_CONNECT_AUDIENCE : API_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(new TextEncoder().encode(secret));

  return NextResponse.json(
    { token, expiresAt: Date.now() + ttlSeconds * 1000 },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
