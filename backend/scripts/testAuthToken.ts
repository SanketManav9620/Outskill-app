/**
 * ============================================================================
 * PER-USER AUTH TOKEN TEST (scripts/testAuthToken.ts)
 * ============================================================================
 * Run: npm run test:auth   (needs API_AUTH_SECRET in backend/.env, no database)
 *
 * Signs tokens exactly like frontend/src/app/api/backend-token/route.ts and checks
 * that the backend accepts only the right ones:
 * - a valid API token resolves to the right user
 * - wrong audience, wrong secret, tampered, expired and subject-less tokens are rejected
 * - Slack OAuth state round-trips the user id and rejects forged state
 * - authMiddleware answers 401 for a missing or invalid token (before touching the DB)
 *
 * 💡 Hinglish Crux: Ye script check karti hai ki backend sirf sahi user ka sahi token
 * maane, aur galat/expired/badla hua token 401 ke sath reject ho.
 */
import assert from 'node:assert/strict';
import { SignJWT } from 'jose';
import { env } from '../src/env';
import {
  API_AUDIENCE,
  SLACK_CONNECT_AUDIENCE,
  signSlackState,
  verifySlackState,
  verifyUserToken,
} from '../src/lib/authToken';
import { authMiddleware, AuthenticatedRequest } from '../src/middleware/auth';
import { AppError } from '../src/middleware/errorHandler';

const encode = (s: string) => new TextEncoder().encode(s);

function sign(
  opts: { sub?: string; audience?: string; secret?: string; expiresIn?: string; issuer?: string } = {}
) {
  const jwt = new SignJWT({ email: 'priya@example.com', name: 'Priya' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(opts.issuer ?? 'outskill-frontend')
    .setAudience(opts.audience ?? API_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(opts.expiresIn ?? '1h');
  if (opts.sub !== '') jwt.setSubject(opts.sub ?? 'google-user-1');
  return jwt.sign(encode(opts.secret ?? env.API_AUTH_SECRET));
}

async function rejects(label: string, run: () => Promise<unknown>) {
  await assert.rejects(run, `${label} should be rejected`);
  console.log(`  ✓ rejects ${label}`);
}

async function runMiddleware(authorization?: string): Promise<unknown> {
  const req = { headers: authorization ? { authorization } : {} } as AuthenticatedRequest;
  return new Promise((resolve) => {
    authMiddleware(req, {} as any, (err?: unknown) => resolve(err));
  });
}

async function main() {
  console.log('API tokens');
  const user = await verifyUserToken(await sign(), API_AUDIENCE);
  assert.equal(user.id, 'google-user-1');
  assert.equal(user.email, 'priya@example.com');
  console.log('  ✓ accepts a valid token and reads the user');

  const other = await verifyUserToken(await sign({ sub: 'google-user-2' }), API_AUDIENCE);
  assert.notEqual(other.id, user.id);
  console.log('  ✓ different Google accounts resolve to different users');

  await rejects('a Slack-connect token used as an API token', async () =>
    verifyUserToken(await sign({ audience: SLACK_CONNECT_AUDIENCE }), API_AUDIENCE)
  );
  await rejects('a token signed with another secret', async () =>
    verifyUserToken(await sign({ secret: 'x'.repeat(48) }), API_AUDIENCE)
  );
  await rejects('a token from another issuer', async () =>
    verifyUserToken(await sign({ issuer: 'someone-else' }), API_AUDIENCE)
  );
  await rejects('an expired token', async () =>
    verifyUserToken(await sign({ expiresIn: '-1m' }), API_AUDIENCE)
  );
  await rejects('a token without a user', async () =>
    verifyUserToken(await sign({ sub: '' }), API_AUDIENCE)
  );
  await rejects('a token whose payload was edited to another user', async () => {
    const [h, , s] = (await sign()).split('.');
    const forged = Buffer.from(
      JSON.stringify({ sub: 'google-user-2', iss: 'outskill-frontend', aud: API_AUDIENCE, exp: 9999999999 })
    ).toString('base64url');
    return verifyUserToken(`${h}.${forged}.${s}`, API_AUDIENCE);
  });

  console.log('Slack OAuth state');
  assert.equal(await verifySlackState(await signSlackState('google-user-1')), 'google-user-1');
  console.log('  ✓ state carries the user through Slack');
  await rejects('an API token passed off as Slack state', async () =>
    verifySlackState(await sign())
  );

  console.log('authMiddleware');
  for (const [label, header] of [
    ['no Authorization header', undefined],
    ['a non-Bearer header', 'Basic abc'],
    ['an invalid token', 'Bearer not-a-token'],
  ] as const) {
    const err = await runMiddleware(header);
    assert.ok(err instanceof AppError && err.statusCode === 401, `${label} should give 401`);
    console.log(`  ✓ 401 for ${label}`);
  }

  console.log('\nAll auth token checks passed.');
}

main().catch((err) => {
  console.error('\n✗ Auth token test failed:', err);
  process.exit(1);
});
