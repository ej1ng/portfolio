import type { NextConfig } from "next";

// Static export: `npm run build` writes plain HTML/CSS/JS to out/, which
// Vercel serves. Vercel builds every push to master (and every pull request,
// at its own preview address); nothing in this repository deploys.
const nextConfig: NextConfig = {
    output: "export",
    trailingSlash: true, // journal/index.html instead of journal.html, so /journal/ is a real folder on any static host
    images: { unoptimized: true },
    turbopack: { root: __dirname },
};

export default nextConfig;
