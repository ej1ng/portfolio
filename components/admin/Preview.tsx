"use client";

import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import BookShelf from "@/components/books/BookShelf";
import ComingSoon from "@/components/ComingSoon";
import Landing from "@/components/landing/Landing";
import Shell from "@/components/Shell";
import type { Site } from "@/lib/site";
import styles from "./Preview.module.css";

// The pages that can be previewed, by address.
const PAGES = ["/", "/work", "/braindump", "/books"] as const;
type Page = (typeof PAGES)[number];
const isPage = (href: string): href is Page => (PAGES as readonly string[]).includes(href);

type Props = {
    /** The draft to show. */
    site: Site;
    open: boolean;
    onClose: () => void;
};

// A popup showing the site as it will look once the draft is committed. Inside
// is the real thing: the same nav, grey boxes and pages the site is built from,
// given the draft's text, drawn at the size of this window and shrunk to fit
// (CSS zoom in Preview.module.css). The nav links and the tabs along the top
// switch pages; the book covers open their popups as on the site.
export default function Preview({ site, open, onClose }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [page, setPage] = useState<Page>("/");

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    // Back to the top when the page changes, as a real page change would be.
    useEffect(() => {
        dialogRef.current?.scrollTo(0, 0);
    }, [page]);

    // A click on the dialog element itself (not its contents) is a click on the backdrop.
    const onBackdropClick = (e: MouseEvent<HTMLDialogElement>) => {
        if (e.target === e.currentTarget) onClose();
    };

    const navigate = (href: string) => {
        if (isPage(href)) setPage(href);
    };
    // The tabs carry the draft's nav labels, falling back to the address.
    const labelFor = (href: Page) => site.nav.find((l) => l.href === href)?.label.trim() || href;

    return (
        <dialog
            ref={dialogRef}
            className={styles.dialog}
            aria-label="Preview of the site with your changes"
            onClose={onClose}
            onClick={onBackdropClick}
        >
            <div className={styles.bar}>
                <span className={styles.name}>preview</span>
                <div className={styles.tabs} role="tablist" aria-label="Page">
                    {PAGES.map((href) => (
                        <button
                            key={href}
                            type="button"
                            role="tab"
                            aria-selected={page === href}
                            className={styles.tab}
                            onClick={() => setPage(href)}
                        >
                            {labelFor(href)}
                        </button>
                    ))}
                </div>
                <span className={styles.hint}>how the site will look once these changes are committed</span>
                <button type="button" className={styles.close} onClick={onClose} aria-label="Close preview">
                    ×
                </button>
            </div>
            <div className={styles.frame}>
                <Shell links={site.nav} onNavigate={navigate}>
                    {page === "/" && <Landing intro={site.home.intro} />}
                    {page === "/work" && <ComingSoon title={site.work.title} note={site.work.note} />}
                    {page === "/braindump" && <ComingSoon title={site.braindump.title} note={site.braindump.note} />}
                    {page === "/books" && <BookShelf title={site.books.title} books={site.books.list} />}
                </Shell>
            </div>
        </dialog>
    );
}
