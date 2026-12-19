import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "@/components/braindump/Braindump.module.css";
import { atLeastOne, formatDate, getBraindump } from "@/lib/content";
import { renderMarkdown } from "@/lib/markdown";

type Props = { params: Promise<{ id: string }> };

// Every public note is built at build time; any other id is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
    return atLeastOne(
        "id",
        getBraindump().map((entry) => entry.id)
    );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { id } = await params;
    const entry = getBraindump().find((item) => item.id === id);
    if (!entry) return {};
    return {
        title: entry.title,
        description: entry.summary,
        openGraph: {
            type: "article",
            title: entry.title,
            description: entry.summary,
            url: `/braindump/${entry.id}`,
            publishedTime: entry.date.toISOString(),
            tags: entry.tags,
        },
    };
}

// One note from the braindump: its title where the page title usually is, the
// date under it, then the note itself.
export default async function BraindumpEntryPage({ params }: Props) {
    const { id } = await params;
    const entry = getBraindump().find((item) => item.id === id);
    if (!entry) notFound();

    const html = await renderMarkdown(entry.content);

    return (
        <main className={styles.page}>
            <article>
                <h1 className={styles.title} data-selectable>
                    {entry.title}
                </h1>
                <p className={`${styles.date} ${styles.faded}`}>
                    <time dateTime={entry.date.toISOString()}>{formatDate(entry.date).toLowerCase()}</time>
                </p>
                <div className={styles.prose} dangerouslySetInnerHTML={{ __html: html }} />
                <p className={styles.back}>
                    <Link className={styles.link} href="/braindump">
                        ← braindump
                    </Link>
                </p>
            </article>
        </main>
    );
}
