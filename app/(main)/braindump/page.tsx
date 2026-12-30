import type { Metadata } from "next";
import BraindumpList from "@/components/braindump/BraindumpList";
import { getBraindumpNotes } from "@/lib/content";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: SITE.braindump.title };

// Notes from the Braindump/ folder of my Obsidian vault, newest first.
// `npm run sync-braindump` copies them into content/braindump (scripts/sync-braindump.mjs);
// the admin page's braindump section does the same on GitHub: "update" makes a
// preview of the vault's notes, "commit" puts them on the site.
// Until there are any, the page shows the note set on the admin page.
export default function BraindumpPage() {
    return <BraindumpList title={SITE.braindump.title} note={SITE.braindump.note} notes={getBraindumpNotes()} />;
}
