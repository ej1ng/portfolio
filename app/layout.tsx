import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import localFont from "next/font/local";
import "katex/dist/katex.min.css";
import "./globals.css";
import ClickSound from "@/components/ClickSound";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/site";

// Fonts are downloaded at build time and self-hosted. Each one becomes a CSS variable;
// --font-text in app/globals.css picks which one the site uses.
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });
const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const satoshi = localFont({
    src: "../public/assets/fonts/Satoshi/Satoshi-Variable.woff2",
    weight: "300 900",
    variable: "--font-satoshi",
    display: "swap",
});

// Runs before the page paints, so there is no flash of the wrong theme.
// Uses the visitor's saved choice, otherwise their device's light/dark setting.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="light"}})();`;

export const metadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    title: {
        default: SITE_TITLE,
        template: `%s | ${SITE_TITLE}`,
    },
    description: SITE_DESCRIPTION,
    icons: { icon: "/assets/images/favicon.png" },
    alternates: {
        types: { "application/rss+xml": "/rss.xml" },
    },
};

// The landing page (app/page.tsx) renders straight into <body>.
// The journal, log and project pages add their navbar and footer in app/(site)/layout.tsx.
export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" className={`${geistMono.variable} ${geistSans.variable} ${inter.variable} ${satoshi.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
            </head>
            <body>
                <ClickSound />
                {children}
            </body>
        </html>
    );
}
