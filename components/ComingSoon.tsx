import styles from "./ComingSoon.module.css";

// A page that only has its title and a short note so far. Both are written in
// content/site.json (work, braindump), which the admin page edits.
export default function ComingSoon({ title, note }: { title: string; note: string }) {
    return (
        <main className={styles.page}>
            <h1 className={styles.title} data-selectable>{title}</h1>
            {note && <p className={styles.note}>{note}</p>}
        </main>
    );
}
