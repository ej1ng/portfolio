import Link from "next/link";
import { formatDate } from "@/lib/format";
import styles from "./Braindump.module.css";

// A note as the list needs it: what the braindump page shows for each, and
// nothing that cannot cross into the browser (the date is an ISO string).
// lib/content.ts makes these from the notes in content/braindump.
export type NoteSummary = { id: string; title: string; date: string; summary?: string };

type ListProps = {
    notes: NoteSummary[];
    /** Whether each title links to its note. Off in the admin's preview, where there is nowhere to go. */
    linkNotes?: boolean;
};

// The list itself: date, title, summary for each note, newest first.
export function NoteList({ notes, linkNotes = true }: ListProps) {
    return (
        <ul className={styles.list}>
            {notes.map((note) => (
                <li key={note.id} className={styles.item}>
                    {note.date && (
                        <time className={`${styles.date} ${styles.faded}`} dateTime={note.date}>
                            {formatDate(note.date).toLowerCase()}
                        </time>
                    )}
                    {linkNotes ? (
                        <Link className={styles.link} href={`/braindump/${note.id}`}>
                            {note.title}
                        </Link>
                    ) : (
                        <span>{note.title}</span>
                    )}
                    {note.summary && <p className={styles.summary}>{note.summary}</p>}
                </li>
            ))}
        </ul>
    );
}

type PageProps = ListProps & {
    title: string;
    /** Shown instead of the list while there are no notes (set on the admin page). */
    note: string;
};

// The braindump page: the title, then the notes, or the note while there are
// none. The site builds it from content/braindump (app/(main)/braindump/page.tsx);
// the admin page's preview draws the same thing with the draft's title and note.
export default function BraindumpList({ title, note, notes, linkNotes }: PageProps) {
    return (
        <main className={styles.page}>
            <h1 className={styles.title} data-selectable>
                {title}
            </h1>
            {notes.length === 0 ? <p className={styles.note}>{note}</p> : <NoteList notes={notes} linkNotes={linkNotes} />}
        </main>
    );
}
