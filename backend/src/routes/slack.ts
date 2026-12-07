import { Router, Response } from 'express';
import { AuthenticatedRequest, authMiddleware, ensureUser } from '../middleware/auth';
import { env } from '../env';
import {
  SLACK_CONNECT_AUDIENCE,
  signSlackState,
  verifySlackState,
  verifyUserToken,
} from '../lib/authToken';
import prisma from '../lib/prisma';
import { asyncHandler, AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * ============================================================================
 * SLACK OAUTH V2 & INTEGRATION CONTROLLER (routes/slack.ts)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Implements the 3-legged Slack OAuth v2 dance.
 * - Saves incoming webhook credentials and channel targets to PostgreSQL.
 * - Allows the frontend dashboard to check whether Slack alerting is active.
 * 
 * 💡 Hinglish Crux:
 * Ye file Slack OAuth integration handle karti hai. User dashboard se "Connect Slack"
 * karta hai, Slack permission deta hai, aur callback me mila incoming webhook URL
 * PostgreSQL me save ho jata hai taaki rate-limit alerts us channel pe bhej sakein.
 * 
 * THE 3-LEGGED OAUTH DANCE (INTERVIEW EXPLANATION):
 * 1. Step 1 (Initiation): User clicks "Connect Slack". Frontend redirects to
 *    GET /auth/slack/start. The server redirects the browser to Slack's authorize page.
 * 2. Step 2 (User Authorization): User selects their Slack workspace and channel,
 *    and clicks "Allow". Slack redirects back to GET /auth/slack/callback with a short-lived ?code=...
 * 3. Step 3 (Token Exchange): Server sends POST to Slack's oauth.v2.access endpoint
 *    with client_id, client_secret, and code. Slack responds with access_token and incoming_webhook.url.
 *    Server stores these in the SlackIntegration database table.
 */

interface SlackOAuthResponse {
  ok: boolean;
  error?: string;
  access_token?: string;
  team?: {
    id: string;
    name?: string;
  };
  incoming_webhook?: {
    url?: string;
    channel?: string;
    channel_id?: string;
    configuration_url?: string;
  };
}

/**
 * GET /auth/slack/start
 * 
 * TASK / PURPOSE:
 * Initiates the Slack OAuth v2 authorization flow.
 * 
 * 💡 Hinglish Crux:
 * Jab user "Connect Slack" button click karta hai, ye endpoint browser ko Slack ke login/permission page pe redirect kar deta hai.
 * 
 * WHEN REQUEST REACHES HERE:
 * When the user clicks the "Connect Slack" button on the dashboard. A browser redirect
 * cannot carry an Authorization header, so the frontend puts a 2-minute token in
 * `?token=` (audience `outskill-slack-connect`, see lib/authToken.ts).
 *
 * HOW IT GENERATES RESPONSE:
 * 1. Verifies `?token=` to learn which user is connecting.
 * 2. Signs an OAuth `state` holding that user id (10 minutes). Slack sends it back
 *    unchanged, so the callback knows whose integration to save, and a forged
 *    callback without a valid state is rejected.
 * 3. Redirects (302) to Slack's authorize URL with client_id, scope, redirect_uri and state.
 *
 * 💡 Hinglish Crux: Pehle yaha koi user pata nahi chalta tha (redirect me header nahi jata),
 * isliye sabka Slack `test-user-id-123` pe save hota tha. Ab token se user pehchan ke
 * `state` me daal dete hain.
 *
 * WHERE CONTROL MOVES NEXT:
 * The user's browser navigates to Slack's OAuth authorization consent screen.
 */
router.get(
  '/auth/slack/start',
  asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    if (!token) {
      throw new AppError('Sign in to connect Slack: no access token was sent.', 401, 'UNAUTHORIZED');
    }

    let tokenUser;
    try {
      tokenUser = await verifyUserToken(token, SLACK_CONNECT_AUDIENCE);
    } catch {
      throw new AppError('This Connect Slack link has expired. Go back and try again.', 401, 'UNAUTHORIZED');
    }
    const user = await ensureUser(tokenUser);
    const state = await signSlackState(user.id);

    const redirectUri = `${req.protocol}://${req.get('host')}/auth/slack/callback`;
    const slackAuthUrl =
      `https://slack.com/oauth/v2/authorize?client_id=${encodeURIComponent(env.SLACK_CLIENT_ID)}` +
      `&scope=incoming-webhook&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&state=${encodeURIComponent(state)}`;

    res.redirect(slackAuthUrl);
  })
);

/**
 * Sends the browser back to the dashboard with a `?slack=` result when FRONTEND_URL is set.
 * Returns false when it is not set, so the caller can answer with JSON instead.
 */
function redirectToDashboard(res: Response, result: 'connected' | 'denied' | 'error'): boolean {
  if (!env.FRONTEND_URL) return false;
  const base = env.FRONTEND_URL.replace(/\/+$/, '');
  res.redirect(`${base}/dashboard?slack=${result}`);
  return true;
}

/**
 * GET /auth/slack/callback
 * 
 * TASK / PURPOSE:
 * Handles the OAuth v2 callback from Slack, exchanges the temporary auth code
 * for a permanent incoming webhook URL, and persists it in PostgreSQL.
 * 
 * 💡 Hinglish Crux:
 * Slack se user authorize hone ke baad code ke sath yaha redirect hota hai. Ye endpoint us code
 * ko Slack API se exchange karke webhook URL leta hai aur DB me save kar deta hai.
 * 
 * WHEN REQUEST REACHES HERE:
 * Slack redirects the user's browser back to this URL after the user approves permissions.
 * 
 * HOW IT GENERATES RESPONSE:
 * 1. Verifies the signed `state` to learn which user started the flow.
 * 2. Extracts the temporary `code` from req.query.
 * 3. Issues an HTTP POST request to `https://slack.com/api/oauth.v2.access`.
 * 4. Validates Slack's JSON response (throws AppError if not ok).
 * 5. Extracts team ID, access token, incoming webhook URL, and channel ID.
 * 6. Upserts a `SlackIntegration` record for THAT user in PostgreSQL.
 * 7. Redirects to `${FRONTEND_URL}/dashboard?slack=connected` (or JSON if FRONTEND_URL is unset).
 *
 * WHERE CONTROL MOVES NEXT:
 * The dashboard loads, shows "Slack connected" and refreshes the badge.
 */
router.get(
  '/auth/slack/callback',
  asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    // The user pressed "Cancel" on Slack's consent screen
    if (typeof req.query.error === 'string') {
      if (redirectToDashboard(res, 'denied')) return;
      throw new AppError(`Slack connection was not approved (${req.query.error})`, 400, 'SLACK_OAUTH_DENIED');
    }

    const state = typeof req.query.state === 'string' ? req.query.state : '';
    let userId: string;
    try {
      userId = await verifySlackState(state);
    } catch {
      if (redirectToDashboard(res, 'error')) return;
      throw new AppError('This Slack connection link is invalid or has expired. Start again from the dashboard.', 400, 'SLACK_STATE_INVALID');
    }

    const code = req.query.code as string;
    if (!code) {
      throw new AppError('Authorization code missing', 400, 'BAD_REQUEST');
    }

    const redirectUri = `${req.protocol}://${req.get('host')}/auth/slack/callback`;

    // Exchange temporary authorization code with Slack's OAuth API
    const params = new URLSearchParams({
      client_id: env.SLACK_CLIENT_ID,
      client_secret: env.SLACK_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
    });

    const response = await fetch('https://slack.com/api/oauth.v2.access', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const data = (await response.json()) as SlackOAuthResponse;

    if (!data.ok) {
      console.error('Slack OAuth code exchange failed:', data.error);
      if (redirectToDashboard(res, 'error')) return;
      throw new AppError(data.error || 'Failed to exchange Slack OAuth code', 400, 'SLACK_OAUTH_ERROR');
    }

    const teamId = data.team?.id || 'unknown';
    const accessToken = data.access_token || '';
    const incomingWebhookUrl = data.incoming_webhook?.url || null;
    const channelId = data.incoming_webhook?.channel_id || null;

    // Check if user already has an existing Slack integration record
    const existing = await prisma.slackIntegration.findFirst({
      where: { userId },
    });

    let slackIntegration;
    if (existing) {
      // Update existing integration with fresh webhook URL and tokens
      slackIntegration = await prisma.slackIntegration.update({
        where: { id: existing.id },
        data: {
          teamId,
          accessToken,
          incomingWebhookUrl,
          channelId,
          connectedAt: new Date(),
        },
      });
    } else {
      // Create new integration record linked to the user
      slackIntegration = await prisma.slackIntegration.create({
        data: {
          userId,
          teamId,
          accessToken,
          incomingWebhookUrl,
          channelId,
          connectedAt: new Date(),
        },
      });
    }

    if (redirectToDashboard(res, 'connected')) return;

    // The webhook URL is a credential, so it is not echoed back
    res.json({
      message: 'Slack integration connected successfully',
      data: {
        id: slackIntegration.id,
        teamId: slackIntegration.teamId,
        channelId: slackIntegration.channelId,
        connectedAt: slackIntegration.connectedAt,
      },
    });
  })
);

/**
 * GET /api/slack/status
 * 
 * TASK / PURPOSE:
 * Checks whether the authenticated user has an active Slack integration connected.
 * 
 * 💡 Hinglish Crux:
 * Dashboard load hote hi check karta hai ki user ka Slack already connected hai ya nahi,
 * taaki UI me green "Slack Connected" badge dikha sake.
 * 
 * WHEN REQUEST REACHES HERE:
 * Polled by the frontend DashboardLayout on mount to render the "Slack connected" badge.
 * 
 * HOW IT GENERATES RESPONSE:
 * Queries PostgreSQL for a SlackIntegration row matching req.user.id.
 * Returns JSON `{ connected: boolean, teamId, teamName, channelId, connectedAt }`.
 * 
 * WHERE CONTROL MOVES NEXT:
 * Sent to client; DashboardLayout sets its local `slackConnected` state.
 */
router.get(
  '/api/slack/status',
  authMiddleware,
  asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = req.user!.id;
    const integration = await prisma.slackIntegration.findFirst({
      where: { userId },
    });

    const teamId = integration?.teamId || null;
    const teamName = teamId ? `Workspace (${teamId})` : null;

    res.json({
      connected: !!integration,
      teamId,
      teamName,
      channelId: integration?.channelId || null,
      connectedAt: integration?.connectedAt || null,
    });
  })
);

export default router;


