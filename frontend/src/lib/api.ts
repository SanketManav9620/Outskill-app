/**
 * ============================================================================
 * BACKEND API CLIENT (lib/api.ts)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - `getBackendUrl()`: the Express backend base URL without a trailing slash.
 * - `apiFetch()`: the ONE way the browser talks to the backend. It attaches the
 *   signed-in user's token (`Authorization: Bearer ...`), parses JSON, and turns
 *   error responses into `Error`s with the backend's message.
 * - `getSlackConnectUrl()`: builds the "Connect Slack" redirect URL with a
 *   2-minute token, because a browser redirect cannot send headers.
 *
 * 💡 Hinglish Crux:
 * Saari backend calls ab `apiFetch` se hoti hain. Ye `/api/backend-token` se user ka
 * token leta hai (1 ghante ke liye cache karta hai) aur har request me lagata hai, taaki
 * backend ko pata ho ki request kis user ki hai. Token expire ho jaye (401) to ek baar
 * naya token leke dobara try karta hai.
 */

export const getBackendUrl = (): string => {
  const rawUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
  return rawUrl.replace(/\/+$/, '');
};

interface TokenResponse {
  token: string;
  expiresAt: number;
}

// Refresh a little before the real expiry so a request never leaves with a dying token
const EXPIRY_MARGIN_MS = 60_000;

let cachedToken: TokenResponse | null = null;
let pendingToken: Promise<TokenResponse> | null = null;

async function errorMessageFrom(res: Response, fallback: string): Promise<string> {
  const json = await res.json().catch(() => ({}));
  return json?.error?.message || (typeof json?.error === 'string' ? json.error : '') || fallback;
}

async function requestToken(purpose?: 'slack'): Promise<TokenResponse> {
  const res = await fetch(`/api/backend-token${purpose ? `?purpose=${purpose}` : ''}`, {
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (!res.ok) {
    throw new Error(await errorMessageFrom(res, 'Could not confirm who is signed in.'));
  }
  return res.json();
}

async function getApiToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedToken && cachedToken.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
    return cachedToken.token;
  }
  // Share one in-flight request between the tables, metrics and search that start together
  if (!pendingToken) {
    pendingToken = requestToken()
      .then((t) => {
        cachedToken = t;
        return t;
      })
      .finally(() => {
        pendingToken = null;
      });
  }
  return (await pendingToken).token;
}

/** Forget the cached token, e.g. right before signing out. */
export function clearApiToken(): void {
  cachedToken = null;
}

/**
 * Calls the backend as the signed-in user.
 * `path` is relative to the backend, e.g. `/api/emails?status=sent`.
 */
export async function apiFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const send = async (token: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(`${getBackendUrl()}${path}`, { ...init, headers });
  };

  let res = await send(await getApiToken());
  if (res.status === 401) {
    // Token may have expired or the secret rotated: get a fresh one and retry once
    res = await send(await getApiToken(true));
  }

  if (!res.ok) {
    throw new Error(await errorMessageFrom(res, `Request failed (${res.status})`));
  }
  return res.json() as Promise<T>;
}

/** URL that starts the Slack OAuth flow for the signed-in user. */
export async function getSlackConnectUrl(): Promise<string> {
  const { token } = await requestToken('slack');
  return `${getBackendUrl()}/auth/slack/start?token=${encodeURIComponent(token)}`;
}
