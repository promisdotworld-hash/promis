import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";
import { Dialogs } from "@/components/Dialogs";
import { Viewport as Fit } from "@/components/Viewport";
import { Shell } from "@/components/shell/Shell";

// Runs before the first paint: whether someone is signed in, and whether they keep the side rail narrow, are known from the last visit.
const HINT = `try{var d=document.documentElement;if(localStorage.getItem("promis:in")==="1")d.dataset.in="1";if(localStorage.getItem("promis:side")==="min")d.dataset.side="min"}catch(e){}`;

export const metadata: Metadata = {
  title: "Promis. Build worlds. Make them playable.",
  description: "Build worlds. Make them playable. Describe a game and Promis builds it: world, characters and code, ready to play and publish.",
  applicationName: "Promis",
  appleWebApp: { capable: true, title: "Promis", statusBarStyle: "black-translucent" }, // opened from the home screen it runs full screen, like an installed app
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: "#050505", width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`} style={{ ["--font-sans" as string]: "var(--font-geist-sans), system-ui, sans-serif", ["--font-mono" as string]: "var(--font-geist-mono), ui-monospace, monospace", ["--font-serif" as string]: "'Instrument Serif', Georgia, serif" }}>
      <head><script dangerouslySetInnerHTML={{ __html: HINT }} /></head>
      <body><Fit /><Shell>{children}</Shell><Dialogs /></body>
    </html>
  );
}
