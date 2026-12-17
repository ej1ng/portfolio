import type { Metadata } from "next";
import SiteAdmin from "@/components/admin/SiteAdmin";

// Not linked from anywhere and kept out of search engines. It is still a public
// page: it only does anything for whoever holds a GitHub token for the repo.
export const metadata: Metadata = {
    title: "admin",
    robots: { index: false, follow: false },
};

export default function AdminPage() {
    return <SiteAdmin />;
}
