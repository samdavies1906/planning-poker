import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { themeBootScript } from "@/lib/themes";
import "./globals.css";
import "./themes.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Planning Poker",
  description: "Free, no sign-up planning poker for agile teams.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} h-full antialiased`}
      // The boot script sets data-theme and data-scheme before React hydrates
      suppressHydrationWarning
    >
      <head>
        {/* Applies the theme saved in Settings before the first paint, so it never flashes */}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        {/* Page views for Vercel Web Analytics; does nothing outside Vercel */}
        <Analytics />
      </body>
    </html>
  );
}
