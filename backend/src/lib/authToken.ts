import { jwtVerify, SignJWT } from 'jose';
import { env } from '../env';

/**
 * ============================================================================
 * USER TOKEN VERIFICATION (lib/authToken.ts)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Verifies the HS256 tokens the frontend signs for the signed-in Google user
 *   (see frontend/src/app/api/backend-token/route.ts). Same `API_AUTH_SECRET`
 *   on both sides.
 * - Signs and verifies the Slack OAuth `state` value, which carries the user id
 *   through Slack's redirect and protects the callback from forged requests.
 *
 * AUDIENCES (a token made for one job is rejected for any other):
 * - outskill-api            → normal API calls (Authorization: Bearer ...)
 * - outskill-slack-connect  → the "Connect Slack" redirect (2-minute token)
 * - outskill-slack-state    → the OAuth state the backend hands to Slack
 *
 * 💡 Hinglish Crux:
 * Ye file token ka signature, expiry, issuer aur audience check karti hai. Agar koi
 * token badle ya kisi aur kaam ka token use kare, verify fail ho jata hai, aur request
 * 401 ke sath reject hoti hai.
 */

const key = new TextEncoder().encode(env.API_AUTH_SECRET);

const FRONTEND_ISSUER = 'outskill-frontend';
const BACKEND_ISSUER = 'outskill-backend';

export const API_AUDIENCE = 'outskill-api';
export const SLACK_CONNECT_AUDIENCE = 'outskill-slack-connect';
const SLACK_STATE_AUDIENCE = 'outskill-slack-state';

export interface TokenUser {
  id: string;
  email?: string;
  name?: string;
  image?: string;
}

const optionalString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

/** Verifies a frontend-issued user token and returns who it belongs to. Throws if invalid. */
export async function verifyUserToken(token: string, audience: string): Promise<TokenUser> {
  const { payload } = await jwtVerify(token, key, {
    algorithms: ['HS256'],
    issuer: FRONTEND_ISSUER,
    audience,
  });
  if (typeof payload.sub !== 'string' || payload.sub.trim() === '') {
    throw new Error('Token has no user');
  }
  return {
    id: payload.sub,
    email: optionalString(payload.email),
    name: optionalString(payload.name),
    image: optionalString(payload.picture),
  };
}

/** Signs the OAuth `state` sent to Slack so the callback knows which user connected. */
export async function signSlackState(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuer(BACKEND_ISSUER)
    .setAudience(SLACK_STATE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(key);
}

/** Returns the user id stored in a Slack OAuth `state`. Throws if forged or expired. */
export async function verifySlackState(state: string): Promise<string> {
  const { payload } = await jwtVerify(state, key, {
    algorithms: ['HS256'],
    issuer: BACKEND_ISSUER,
    audience: SLACK_STATE_AUDIENCE,
  });
  if (typeof payload.sub !== 'string' || payload.sub.trim() === '') {
    throw new Error('State has no user');
  }
  return payload.sub;
}
