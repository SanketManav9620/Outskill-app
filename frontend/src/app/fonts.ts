import { Young_Serif, Schibsted_Grotesk } from 'next/font/google';

/**
 * ============================================================================
 * SHARED FONTS (app/fonts.ts)
 * ============================================================================
 * Loaded once in app/layout.tsx and exposed as CSS variables on <html>, so the
 * landing page (landing.css), login and dashboard (Tailwind `font-display` /
 * `font-sans`) all use the same two typefaces:
 * - Young Serif: headings and big numbers
 * - Schibsted Grotesk: everything else
 *
 * 💡 Hinglish Crux: Dono fonts yaha ek hi baar load hote hain aur poori app me use hote hain,
 * taaki landing page aur dashboard ek hi product jaise dikhein.
 */
export const displayFont = Young_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--ld-font-display',
  display: 'swap',
});

export const textFont = Schibsted_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--ld-font-text',
  display: 'swap',
});
