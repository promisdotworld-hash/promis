import type { Config } from "tailwindcss";
// Design tokens live in src/app/globals.css as CSS variables. Tailwind only maps them.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        void: "var(--void)", deep: "var(--deep)", raised: "var(--raised)", line: "var(--line)",
        ink: "var(--ink)", dim: "var(--dim)", faint: "var(--faint)", silver: "var(--silver)",
      },
      fontFamily: { sans: "var(--font-sans)", mono: "var(--font-mono)", serif: "var(--font-serif)" },
      transitionTimingFunction: { core: "cubic-bezier(0.22, 1, 0.36, 1)" },
    },
  },
  plugins: [],
};
export default config;
