"use client";

import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import type { Book } from "@/lib/books";
import StarRating from "./StarRating";
import styles from "./BookCard.module.css";

type Props = {
    book: Book;
    /** Position in the list, shown as "01", "02"... */
    index: number;
    /** Stars given, 0 (none) to 5. On the public site this comes from content/books/ratings.json. */
    rating: number;
    /** Given on the admin page only: makes the stars clickable. */
    onRate?: (rating: number) => void;
};

// A mock book cover (a button). Clicking it opens a popup laid out like a
// palette card: a numbered heading, the author line, the title in the display
// face, then a row of star tiles with the rating and a few facts about the book.
// The popup closes on the × button, Escape, or a click on the backdrop.
export default function BookCard({ book, index, rating, onRate }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    // A click on the dialog element itself (not its contents) is a click on the backdrop.
    const onBackdropClick = (e: MouseEvent<HTMLDialogElement>) => {
        if (e.target === e.currentTarget) setOpen(false);
    };

    const number = String(index + 1).padStart(2, "0");
    const titleId = `book-${book.id}-title`;
    const score = rating ? `${rating} / 5` : "— / 5";

    return (
        <div className={styles.item}>
            <button type="button" className={styles.cover} onClick={() => setOpen(true)} aria-haspopup="dialog">
                <span className={styles.coverNumber}>{number}</span>
                <span className={styles.coverTitle}>{book.title.toLowerCase()}.</span>
                <span className={styles.coverAuthor}>{book.author}</span>
            </button>
            <p className={styles.caption}>{rating ? score : "not rated yet"}</p>

            <dialog
                ref={dialogRef}
                className={styles.dialog}
                aria-labelledby={titleId}
                onClose={() => setOpen(false)}
                onClick={onBackdropClick}
            >
                <div className={styles.panel}>
                    <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close">
                        ×
                    </button>
                    <h2 id={titleId} className={styles.heading}>
                        {number} / {book.title}
                    </h2>
                    <p className={styles.byline}>
                        {book.author} — {book.year}.{book.subtitle && <span className={styles.original}>{book.subtitle}</span>}
                    </p>
                    <p className={styles.display}>{book.title.toLowerCase()}.</p>

                    <div className={styles.row}>
                        <div className={styles.field}>
                            <span className={styles.label}>rating</span>
                            <StarRating value={rating} onChange={onRate} />
                            <span className={styles.value}>{score}</span>
                        </div>
                    </div>

                    <dl className={styles.facts}>
                        <div className={styles.fact}>
                            <dt className={styles.label}>author</dt>
                            <dd className={styles.value}>{book.author}</dd>
                        </div>
                        <div className={styles.fact}>
                            <dt className={styles.label}>published</dt>
                            <dd className={styles.value}>{book.year}</dd>
                        </div>
                        <div className={styles.fact}>
                            <dt className={styles.label}>pages</dt>
                            <dd className={styles.value}>{book.pages}</dd>
                        </div>
                        <div className={styles.fact}>
                            <dt className={styles.label}>status</dt>
                            <dd className={styles.value}>{book.status}</dd>
                        </div>
                    </dl>
                </div>
            </dialog>
        </div>
    );
}
