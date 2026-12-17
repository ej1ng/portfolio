import BookCard from "./BookCard";
import type { Book } from "@/lib/site";
import styles from "./Books.module.css";

// The books page: a shelf of mock book covers. Click one for its card: the
// rating, a few facts and the review. The admin page's preview renders this
// with the books being edited.
export default function BookShelf({ title, books }: { title: string; books: Book[] }) {
    return (
        <main className={styles.page}>
            <h1 className={styles.title} data-selectable>{title}</h1>
            <ul className={styles.shelf}>
                {books.map((book, i) => (
                    <li key={book.id}>
                        <BookCard book={book} index={i} />
                    </li>
                ))}
            </ul>
        </main>
    );
}
