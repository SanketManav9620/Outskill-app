import type { Metadata } from 'next';
import './globals.css';
import { Providers } from '@/components/Providers';
import { displayFont, textFont } from './fonts';

/**
 * ============================================================================
 * ROOT HTML LAYOUT COMPONENT (app/layout.tsx)
 * ============================================================================
 * WHAT THIS FILE DOES:
 * - Serves as the top-level shell for all pages in the Next.js App Router application.
 * - Injects SEO metadata tags into the HTML `<head>`.
 * - Imports global Tailwind CSS styles.
 * - Wraps child page hierarchies inside client-side context providers (`Providers`).
 *
 * 💡 Hinglish Crux (Data Flow & Work):
 * Ye pooray frontend ka main parent container hai. Jab bhi user kisi bhi page
 * (`/`, `/login`, `/dashboard`) par jata hai, Next.js sabse pehle is layout ko load
 * karta hai. Ye `globals.css` lagata hai aur `Providers` ke zariye login session ka
 * context pooray app me accessible banata hai.
 *
 * CONTROL FLOW:
 * Every route in Next.js (e.g. `/`, `/login`, `/dashboard`) renders inside this
 * RootLayout component. The `{children}` prop is replaced by the matching `page.tsx`.
 */

export const metadata: Metadata = {
  title: 'Outskill Mailer',
  description: 'Schedule emails, keep every sender under its hourly limit, and track every send.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${displayFont.variable} ${textFont.variable}`}>
      <body className="bg-manila font-sans text-ink antialiased">
        {/* NextAuth SessionProvider context wrapper */}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
