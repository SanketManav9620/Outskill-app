import type { Config } from "tailwindcss";

/**
 * Design tokens shared by the landing page (app/landing.css), login and dashboard.
 * Manila-envelope palette: a darker beige page, lighter paper surfaces, ink-navy type,
 * and plum only for the main action. Status colours are used only for statuses.
 */
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        manila: "#dccba8", // page background
        paper: "#ebe0c8", // raised panels, inputs
        slip: "#f3ebd9", // reading surfaces (tables, dialogs)
        kraft: "#bfa77c", // borders
        ink: { DEFAULT: "#1f2b45", soft: "#4a5168" }, // text
        plum: { DEFAULT: "#6e2a7e", deep: "#561f63" }, // primary action
        sent: "#2e6a4c", // delivered
        held: "#8a5a12", // waiting / warnings
        fail: "#9a3b2e", // failed

        // Legacy names kept so older markup still compiles
        bgMain: "#f8f7fa",
        lavenderSoft: "#c7bcd3",
        navyDark: "#23456c",
        purpleBrand: "#6e2a7e",
        purpleHover: "#582165",
        blueAccent: "#5e80c4",
        borderSoft: "#e2deea",
        mutedText: "#627289",
      },
      fontFamily: {
        display: ["var(--ld-font-display)", "Georgia", "serif"],
        sans: ["var(--ld-font-text)", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
      boxShadow: {
        paper:
          "0 1px 0 rgba(255,255,255,0.6) inset, 0 1px 2px rgba(70,50,15,0.06), 0 12px 28px -16px rgba(70,50,15,0.28)",
        lift: "0 1px 0 rgba(255,255,255,0.18) inset, 0 6px 16px -6px rgba(86,31,99,0.55)",
      },
    },
  },
  plugins: [],
};
export default config;
