"use client";

import { useEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { readCover } from "@/lib/covers";
import { BOOK_STATUSES, type Book } from "@/lib/site";
import StarRating from "./StarRating";
import styles from "./BookCard.module.css";

type Props = {
    /** The book, with its stars and review. On the public site this comes from content/site.json. */
    book: Book;
    /** Position in the list, shown as "01", "02"... */
    index: number;
    /** Given on the admin page only: changes the book in the draft. Makes its details, stars and review editable. */
    onEdit?: (change: Partial<Book>) => void;
    /** Admin page: takes the book off the shelf (in the draft). */
    onRemove?: () => void;
    /** Admin page: this book has changes that are not committed yet. */
    pending?: boolean;
    /** Admin page: commits every pending change (not just this book's). */
    onCommit?: () => void;
    /** Admin page: throws away every pending change. */
    onDiscard?: () => void;
    /** A line shown at the foot of the popup saying what is happening (admin page). */
    status?: ReactNode;
    /** Admin page: open the popup straight away (for a book that was just added). */
    openAtFirst?: boolean;
};

// Digits only, so "1987abc" becomes 1987 and "" becomes 0 (unknown).
const toCount = (text: string) => Number(text.replace(/\D/g, "")) || 0;

// A book cover (a button): the cover photo uploaded on the admin page, or,
// for a book without one, a mock cover with the number, title and author.
// Clicking it opens a popup laid out like a palette card: a numbered heading,
// the author line, the title in the display face, a row of star tiles with
// the rating, a few facts, and the review. The popup closes on the × button,
// Escape, or a click on the backdrop.
//
// On the admin page every part of the popup can be typed into; the edits go
// to a draft held by the page, and nothing reaches GitHub until commit is pressed.
export default function BookCard({ book, index, onEdit, onRemove, pending, onCommit, onDiscard, status, openAtFirst }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(Boolean(openAtFirst));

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
    const title = book.title.trim() || "untitled";
    const score = book.rating ? `${book.rating} / 5` : "— / 5";
    const year = book.year || "—";
    const editing = Boolean(onEdit);

    // Admin page: a photo picked in the file input becomes the book's cover in
    // the draft (shrunk to a small JPEG first, see lib/covers.ts).
    const pickCover = async (file: File | undefined) => {
        if (!file || !onEdit) return;
        try {
            onEdit({ cover: await readCover(file) });
        } catch (e) {
            window.alert(e instanceof Error ? e.message : "Could not read that image.");
        }
    };

    return (
        <div className={styles.item}>
            {book.cover ? (
                <button
                    type="button"
                    className={`${styles.cover} ${styles.coverPhoto}`}
                    onClick={() => setOpen(true)}
                    aria-haspopup="dialog"
                    aria-label={`${number} ${title}`}
                >
                    <img className={styles.coverImage} src={book.cover} alt="" />
                </button>
            ) : (
                <button type="button" className={styles.cover} onClick={() => setOpen(true)} aria-haspopup="dialog">
                    <span className={styles.coverNumber}>{number}</span>
                    <span className={styles.coverTitle}>{title.toLowerCase()}.</span>
                    <span className={styles.coverAuthor}>{book.author}</span>
                </button>
            )}
            <p className={styles.caption}>{book.rating ? score : "not rated yet"}</p>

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

                    {onEdit ? (
                        <>
                            <h2 id={titleId} className={`${styles.heading} ${styles.headingEdit}`}>
                                <span>{number} /</span>
                                <input
                                    className={`${styles.edit} ${styles.editTitle}`}
                                    value={book.title}
                                    placeholder="title"
                                    aria-label="title"
                                    spellCheck={false}
                                    onChange={(e) => onEdit({ title: e.target.value })}
                                />
                            </h2>
                            <p className={styles.byline}>
                                <input
                                    className={`${styles.edit} ${styles.editAuthor}`}
                                    value={book.author}
                                    placeholder="author"
                                    aria-label="author"
                                    spellCheck={false}
                                    onChange={(e) => onEdit({ author: e.target.value })}
                                />{" "}
                                — {year}.
                                <input
                                    className={`${styles.edit} ${styles.editSubtitle}`}
                                    value={book.subtitle ?? ""}
                                    placeholder="original title"
                                    aria-label="title in its original language"
                                    spellCheck={false}
                                    onChange={(e) => onEdit({ subtitle: e.target.value })}
                                />
                            </p>
                        </>
                    ) : (
                        <>
                            <h2 id={titleId} className={styles.heading}>
                                {number} / {book.title}
                            </h2>
                            <p className={styles.byline}>
                                {book.author} — {year}.{book.subtitle && <span className={styles.original}>{book.subtitle}</span>}
                            </p>
                        </>
                    )}
                    <p className={styles.display}>{title.toLowerCase()}.</p>

                    <div className={styles.row}>
                        <div className={styles.field}>
                            <span className={styles.label}>rating</span>
                            <StarRating value={book.rating} onChange={onEdit && ((rating) => onEdit({ rating }))} />
                            <span className={styles.value}>{score}</span>
                        </div>
                    </div>

                    <dl className={styles.facts}>
                        <div className={styles.fact}>
                            <dt className={styles.label}>author</dt>
                            <dd className={styles.value}>{book.author || "—"}</dd>
                        </div>
                        <div className={styles.fact}>
                            <dt className={styles.label}>published</dt>
                            <dd className={styles.value}>
                                {onEdit ? (
                                    <input
                                        className={`${styles.edit} ${styles.editNumber}`}
                                        value={book.year || ""}
                                        inputMode="numeric"
                                        placeholder="year"
                                        aria-label="year first published"
                                        onChange={(e) => onEdit({ year: toCount(e.target.value) })}
                                    />
                                ) : (
                                    year
                                )}
                            </dd>
                        </div>
                        <div className={styles.fact}>
                            <dt className={styles.label}>pages</dt>
                            <dd className={styles.value}>
                                {onEdit ? (
                                    <input
                                        className={`${styles.edit} ${styles.editNumber}`}
                                        value={book.pages || ""}
                                        inputMode="numeric"
                                        placeholder="pages"
                                        aria-label="pages"
                                        onChange={(e) => onEdit({ pages: toCount(e.target.value) })}
                                    />
                                ) : (
                                    book.pages || "—"
                                )}
                            </dd>
                        </div>
                        {onEdit && (
                            <div className={styles.fact}>
                                <dt className={styles.label}>cover</dt>
                                <dd className={`${styles.value} ${styles.coverActions}`}>
                                    <label className={styles.upload}>
                                        {book.cover ? "replace photo" : "upload a photo"}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className={styles.fileInput}
                                            onChange={(e) => {
                                                void pickCover(e.target.files?.[0]);
                                                e.target.value = "";
                                            }}
                                        />
                                    </label>
                                    {book.cover && (
                                        <button type="button" className={styles.upload} onClick={() => onEdit({ cover: undefined })}>
                                            remove
                                        </button>
                                    )}
                                </dd>
                            </div>
                        )}
                        <div className={styles.fact}>
                            <dt className={styles.label}>status</dt>
                            <dd className={styles.value}>
                                {onEdit ? (
                                    <select
                                        className={styles.edit}
                                        value={book.status}
                                        aria-label="status"
                                        onChange={(e) => onEdit({ status: e.target.value as Book["status"] })}
                                    >
                                        {BOOK_STATUSES.map((s) => (
                                            <option key={s} value={s}>
                                                {s}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    book.status
                                )}
                            </dd>
                        </div>
                    </dl>

                    {onEdit ? (
                        <div className={styles.review}>
                            <label className={styles.label} htmlFor={`review-${book.id}`}>
                                review
                            </label>
                            <textarea
                                id={`review-${book.id}`}
                                className={styles.reviewBox}
                                value={book.review}
                                rows={6}
                                spellCheck
                                placeholder="what did you think?"
                                onChange={(e) => onEdit({ review: e.target.value })}
                            />
                        </div>
                    ) : (
                        book.review && (
                            <div className={styles.review}>
                                <span className={styles.label}>review</span>
                                <p className={styles.reviewText}>{book.review}</p>
                            </div>
                        )
                    )}

                    {editing && (
                        <div className={styles.footer}>
                            {onCommit && (
                                <button type="button" className={styles.commit} disabled={!pending} onClick={onCommit}>
                                    commit
                                </button>
                            )}
                            {pending && onDiscard && (
                                <button type="button" className={styles.discard} onClick={onDiscard}>
                                    discard changes
                                </button>
                            )}
                            {onRemove && (
                                <button type="button" className={styles.discard} onClick={onRemove}>
                                    remove book
                                </button>
                            )}
                            {status && <span className={styles.status}>{status}</span>}
                        </div>
                    )}
                </div>
            </dialog>
        </div>
    );
}
