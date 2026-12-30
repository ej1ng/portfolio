import type { Metadata } from "next";
import SiteAdmin from "@/components/admin/SiteAdmin";
import { getBraindumpNotes } from "@/lib/content";

// Not linked from anywhere and kept out of search engines. It is still a public
// page: it only does anything for whoever holds a GitHub token for the repo.
export const metadata: Metadata = {
    title: "admin",
    robots: { index: false, follow: false },
};

// The notes are read here, at build time, so the admin page and its preview
// show the braindump as the site does. Vercel rebuilds both together on every
// push to master, so they stay in step.
export default function AdminPage() {
    return <SiteAdmin notes={getBraindumpNotes()} />;
}
