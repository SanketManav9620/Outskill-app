'use client';

import React from 'react';
import { SessionProvider } from 'next-auth/react';

/**
 * ============================================================================
 * CLIENT CONTEXT PROVIDERS WRAPPER (components/Providers.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Creates a Client Component boundary (`'use client'`) to wrap React context providers.
 * - Injects NextAuth's `SessionProvider` into the React component tree.
 * 
 * 💡 Hinglish Crux (Data Flow & Work):
 * Next.js 14 me `layout.tsx` Server Component hota hai, jo direct React Context use nahi kar sakta.
 * Isliye ye alag se Client Component banaya gaya hai jo NextAuth ke `SessionProvider` se children ko
 * wrap karta hai, taaki kisi bhi component me `useSession()` call karke user ka login data mil sake.
 * 
 * WHY IS THIS A SEPARATE FILE? (INTERVIEW CONCEPT):
 * In Next.js App Router, `layout.tsx` is a Server Component by default. Server Components
 * cannot use React Context (`createContext`) directly. By isolating `SessionProvider`
 * inside a dedicated Client Component (`Providers.tsx`), the root layout remains a Server
 * Component while allowing deep child components (like `useSession()`) to access user sessions.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}

