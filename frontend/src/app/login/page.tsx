'use client';

import React, { useEffect } from 'react';
import { signIn, useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

/**
 * ============================================================================
 * LOGIN / AUTHENTICATION PAGE (app/login/page.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Provides the authentication entry point for users.
 * - Integrates with NextAuth's `signIn` client helper to trigger Google OAuth.
 * - Monitors session state with `useSession()`: automatically redirects already-authenticated
 *   users to `/dashboard`.
 *
 * 💡 Hinglish Crux (Data Flow & Work):
 * Ye login page hai. User jaise hi page par aata hai, `useSession()` check karta hai ki user
 * already logged in hai ya nahi. Agar pehle se logged in hai, toh turant `/dashboard` bhej deta hai.
 * Agar logged in nahi hai, toh "Sign in with Google" button click hone par NextAuth ke zariye Google
 * ke consent screen pe bhejta hai.
 *
 * CONTROL FLOW:
 * 1. User arrives at `/login`.
 * 2. `useEffect` checks session status. If already 'authenticated', routes directly to `/dashboard`.
 * 3. If unauthenticated, user clicks "Sign in with Google".
 * 4. `signIn('google', { callbackUrl: '/dashboard' })` redirects browser to Google OAuth.
 */
export default function LoginPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  /**
   * Session Check Redirection Effect:
   * 💡 Hinglish Crux: Agar user ka status 'authenticated' ho gaya, toh bina time waste kiye dashboard pe push kar do.
   */
  useEffect(() => {
    if (status === 'authenticated') {
      router.push('/dashboard');
    }
  }, [status, router]);

  /**
   * handleGoogleSignIn()
   * 💡 Hinglish Crux: Google OAuth popup/redirect trigger karta hai aur login ke baad `/dashboard` pe wapas lata hai.
   */
  const handleGoogleSignIn = () => {
    signIn('google', { callbackUrl: '/dashboard' });
  };

  const isChecking = status === 'loading' || status === 'authenticated';

  return (
    <div className="paper-texture flex min-h-screen flex-col bg-manila text-ink">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-5 sm:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-md"
          aria-label="Outskill Mailer home"
        >
          <svg className="h-8 w-8 text-plum" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="2" />
            <circle
              cx="20"
              cy="20"
              r="13.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="2 2.2"
            />
            <path
              d="M12.5 15.5h15v10h-15z M12.5 15.5l7.5 5.6 7.5-5.6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-xl">Outskill Mailer</span>
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-kraft bg-slip shadow-paper">
          <div
            className="h-1.5 w-full opacity-85"
            style={{
              background:
                'repeating-linear-gradient(-45deg,#6e2a7e 0 10px,#f3ebd9 10px 16px,#1f2b45 16px 26px,#f3ebd9 26px 32px)',
            }}
            aria-hidden="true"
          />
          <div className="px-7 pb-8 pt-7 sm:px-9">
            <h1 className="font-display text-3xl leading-tight">Sign in to your mail room</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
              Your scheduled, sent and failed emails are waiting. Only you can see them.
            </p>

            <button
              id="google-signin-btn"
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isChecking}
              className="mt-7 flex w-full items-center justify-center gap-3 rounded-full border-[1.5px] border-ink bg-slip px-5 py-3 text-[15px] font-semibold text-ink transition-colors hover:bg-ink hover:text-slip disabled:cursor-wait disabled:opacity-60"
            >
              <svg
                className="h-5 w-5 rounded-full bg-white p-[1px]"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              {status === 'authenticated' ? 'Opening your dashboard…' : 'Continue with Google'}
            </button>

            <p className="mt-5 text-center text-[13px] text-ink-soft">
              New here? Signing in with Google creates your account.
            </p>
          </div>
        </div>
      </main>

      <footer className="pb-8 text-center text-[13px] text-ink-soft">
        <Link href="/" className="underline-offset-4 hover:text-ink hover:underline">
          Back to the home page
        </Link>
      </footer>
    </div>
  );
}
