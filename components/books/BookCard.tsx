"use client";

import { useEffect, useRef, useState } from "react";
import type { DragEvent, MouseEvent, ReactNode } from "react";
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

// A book on the shelf (a button): its cover photo, uploaded on the admin page,
// or a "no image" mark until it has one. Clicking it opens a popup in the
// site's own colours: the cover on the left; the title, author, stars and a
// few facts on the right; the review across the bottom. The popup closes on
// the × button, Escape, or a click on the backdrop.
//
// On the admin page every part of the popup can be typed into, the cover is a
// drop zone for a photo, and the edits go to a draft held by the page; nothing
// reaches GitHub until commit is pressed.
export default function BookCard({ book, index, onEdit, onRemove, pending, onCommit, onDiscard, status, openAtFirst }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(Boolean(openAtFirst));
    const [dragging, setDragging] = useState(false);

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

    // Admin page: a photo chosen or dropped becomes the book's cover in the
    // draft (shrunk to a small JPEG first, see lib/covers.ts).
    const pickCover = async (file: File | undefined) => {
        if (!file || !onEdit) return;
        try {
            onEdit({ cover: await readCover(file) });
        } catch (e) {
            window.alert(e instanceof Error ? e.message : "Could not read that image.");
        }
    };
    const onDragOver = (e: DragEvent) => {
        e.preventDefault();
        setDragging(true);
    };
    const onDrop = (e: DragEvent) => {
        e.preventDefault();
        setDragging(false);
        void pickCover(e.dataTransfer.files?.[0]);
    };

    const number = String(index + 1).padStart(2, "0");
    const titleId = `book-${book.id}-title`;
    const title = book.title.trim() || "untitled";
    const score = book.rating ? `${book.rating} / 5` : "— / 5";
    const year = book.year || "—";
    const editing = Boolean(onEdit);

    const picture = book.cover ? <img className={styles.coverImage} src={book.cover} alt="" /> : <NoImage />;

    return (
        <div className={styles.item}>
            <button type="button" className={styles.cover} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${number} ${title}`}>
                {picture}
            </button>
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

                    <div className={styles.top}>
                        {/* Left: the cover. On the admin page it takes a dropped or chosen photo. */}
                        <div className={styles.side}>
                            {onEdit ? (
                                <>
                                    <label
                                        className={styles.drop}
                                        data-dragging={dragging || undefined}
                                        onDragOver={onDragOver}
                                        onDragLeave={() => setDragging(false)}
                                        onDrop={onDrop}
                                    >
                                        {picture}
                                        <span className={styles.dropHint}>{book.cover ? "drop or click to replace" : "drop a photo here, or click to choose one"}</span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className={styles.fileInput}
                                            aria-label="cover photo"
                                            onChange={(e) => {
                                                void pickCover(e.target.files?.[0]);
                                                e.target.value = "";
                                            }}
                                        />
                                    </label>
                                    {book.cover && (
                                        <button type="button" className={styles.textButton} onClick={() => onEdit({ cover: undefined })}>
                                            remove photo
                                        </button>
                                    )}
                                </>
                            ) : (
                                <div className={styles.sideCover}>{picture}</div>
                            )}
                        </div>

                        {/* Right: who and what, the stars, the facts */}
                        <div className={styles.details}>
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

                            <div className={styles.field}>
                                <span className={styles.label}>rating</span>
                                <span className={styles.stars}>
                                    <StarRating value={book.rating} onChange={onEdit && ((rating) => onEdit({ rating }))} />
                                    <span className={styles.value}>{score}</span>
                                </span>
                            </div>

                            <dl className={styles.facts}>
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
                        </div>
                    </div>

                    {/* Across the bottom: the review */}
                    {onEdit ? (
                        <div className={styles.review}>
                            <label className={styles.label} htmlFor={`review-${book.id}`}>
                                review
                            </label>
                            <textarea
                                id={`review-${book.id}`}
                                className={styles.reviewBox}
                                value={book.review}
                                rows={5}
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

// The "no image" mark shown where a cover photo would be: a picture frame
// with a crossed-out landscape, in the page's faded text colour.
function NoImage() {
    return (
        <span className={styles.noImage} aria-hidden="true">
            <svg viewBox="0 0 48 48" className={styles.noImageGlyph}>
                <rect x="6" y="10" width="36" height="28" />
                <circle cx="17" cy="19" r="3" />
                <path d="M6 34l11-10 8 7 6-5 11 9" />
                <path d="M8 6l32 36" />
            </svg>
        </span>
    );
}
