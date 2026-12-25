import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/braindump/Braindump.module.css";
import { formatDate, getBraindump } from "@/lib/content";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: SITE.braindump.title };

// Notes from the Braindump/ folder of my Obsidian vault, newest first.
// `npm run sync-braindump` copies them into content/braindump (scripts/sync-braindump.mjs);
// the admin page's braindump section does the same on GitHub: "update" makes a
// preview of the vault's notes, "commit" puts them on the site.
// Until there are any, the page shows the note set on the admin page.
export default function BraindumpPage() {
    const entries = getBraindump();

    return (
        <main className={styles.page}>
            <h1 className={styles.title} data-selectable>
                {SITE.braindump.title}
            </h1>
            {entries.length === 0 ? (
                <p className={styles.note}>{SITE.braindump.note}</p>
            ) : (
                <ul className={styles.list}>
                    {entries.map((entry) => (
                        <li key={entry.id} className={styles.item}>
                            <time className={`${styles.date} ${styles.faded}`} dateTime={entry.date.toISOString()}>
                                {formatDate(entry.date).toLowerCase()}
                            </time>
                            <Link className={styles.link} href={`/braindump/${entry.id}`}>
                                {entry.title}
                            </Link>
                            {entry.summary && <p className={styles.summary}>{entry.summary}</p>}
                        </li>
                    ))}
                </ul>
            )}
        </main>
    );
}
