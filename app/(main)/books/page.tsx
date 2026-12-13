import type { Metadata } from "next";
import BookCard from "@/components/books/BookCard";
import styles from "@/components/books/Books.module.css";
import ratingsJson from "@/content/books/ratings.json";
import { BOOKS } from "@/lib/books";
import type { Ratings } from "@/lib/ratings";

export const metadata: Metadata = { title: "books" };

// My ratings, read when the site is built (the admin page writes this file).
const ratings = ratingsJson as Ratings;

// A shelf of mock book covers. Click one for its card: the rating and a few
// facts. The books themselves are listed in lib/books.ts; ratings are given on
// the admin page (app/(main)/admin).
export default function BooksPage() {
    return (
        <main className={styles.page}>
            <h1 className={styles.title} data-selectable>books</h1>
            <ul className={styles.shelf}>
                {BOOKS.map((book, i) => (
                    <li key={book.id}>
                        <BookCard book={book} index={i} rating={ratings[book.id] ?? 0} />
                    </li>
                ))}
            </ul>
        </main>
    );
}
