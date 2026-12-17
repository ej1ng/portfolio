import type { Metadata } from "next";
import BookCard from "@/components/books/BookCard";
import styles from "@/components/books/Books.module.css";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: SITE.books.title };

// A shelf of mock book covers. Click one for its card: the rating, a few facts
// and the review. The books, their stars and reviews are all written in
// content/site.json (books), which the admin page (app/(main)/admin) edits.
export default function BooksPage() {
    return (
        <main className={styles.page}>
            <h1 className={styles.title} data-selectable>{SITE.books.title}</h1>
            <ul className={styles.shelf}>
                {SITE.books.list.map((book, i) => (
                    <li key={book.id}>
                        <BookCard book={book} index={i} />
                    </li>
                ))}
            </ul>
        </main>
    );
}
