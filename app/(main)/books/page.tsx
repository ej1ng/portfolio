import type { Metadata } from "next";
import BookCard from "@/components/books/BookCard";
import styles from "@/components/books/Books.module.css";
import reviewsJson from "@/content/books/reviews.json";
import { BOOKS } from "@/lib/books";
import type { Reviews } from "@/lib/reviews";

export const metadata: Metadata = { title: "books" };

// My stars and reviews, read when the site is built (the admin page writes this file).
const reviews = reviewsJson as Reviews;

// A shelf of mock book covers. Click one for its card: the rating, a few facts
// and the review. The books themselves are listed in lib/books.ts; stars and
// reviews are given on the admin page (app/(main)/admin).
export default function BooksPage() {
    return (
        <main className={styles.page}>
            <h1 className={styles.title} data-selectable>books</h1>
            <ul className={styles.shelf}>
                {BOOKS.map((book, i) => {
                    const entry = reviews[book.id];
                    return (
                        <li key={book.id}>
                            <BookCard book={book} index={i} rating={entry?.rating ?? 0} review={entry?.review ?? ""} />
                        </li>
                    );
                })}
            </ul>
        </main>
    );
}
