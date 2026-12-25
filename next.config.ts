import type { NextConfig } from "next";

// Static export: `npm run build` writes plain HTML/CSS/JS to out/, which
// Vercel serves. Vercel builds every push to master (and every pull request,
// at its own preview address); nothing in this repository deploys.
const nextConfig: NextConfig = {
    output: "export",
    trailingSlash: true, // braindump/index.html instead of braindump.html, so /braindump/ is a real folder on any static host
    // The branch this build came from (Vercel sets it; empty when building by
    // hand). The admin page runs the braindump workflow from that branch, so a
    // pull request's preview tries the workflow as changed in the pull request.
    env: { BUILT_FROM_BRANCH: process.env.VERCEL_GIT_COMMIT_REF ?? "" },
    images: { unoptimized: true },
    turbopack: { root: __dirname },
};

export default nextConfig;
