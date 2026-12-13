"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import BookCard from "./BookCard";
import { BOOKS } from "@/lib/books";
import { GitHubError, REPO, REVIEWS_PATH, fetchReviews, saveReviews, type Review, type Reviews } from "@/lib/reviews";
import shelf from "./Books.module.css";
import styles from "./BooksAdmin.module.css";

// The browser remembers the token under this key...
const TOKEN_KEY = "github-token";
// ...and uncommitted edits under this one, so they survive closing the page.
const DRAFT_KEY = "books-draft";
const ACTIONS_URL = `https://github.com/${REPO.owner}/${REPO.name}/actions`;
const TOKEN_URL = "https://github.com/settings/personal-access-tokens/new";

type Status = { kind: "idle" } | { kind: "loading" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

const EMPTY: Review = { rating: 0, review: "" };

function readToken() {
    try {
        return localStorage.getItem(TOKEN_KEY) ?? "";
    } catch {
        return "";
    }
}

function writeToken(token: string) {
    try {
        if (token) localStorage.setItem(TOKEN_KEY, token);
        else localStorage.removeItem(TOKEN_KEY);
    } catch {
        /* storage blocked: the token lasts until the page is left */
    }
}

function readDraft(): Reviews {
    try {
        const parsed = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}");
        return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        return {};
    }
}

function writeDraft(changes: Reviews) {
    try {
        if (Object.keys(changes).length) localStorage.setItem(DRAFT_KEY, JSON.stringify(changes));
        else localStorage.removeItem(DRAFT_KEY);
    } catch {
        /* storage blocked: edits last until the page is left */
    }
}

const same = (a: Review, b: Review) => a.rating === b.rating && a.review.trim() === b.review.trim();

// The private side of the books page. It is the same shelf, but in each popup
// the stars can be clicked and the review written. Those edits are a draft:
// nothing reaches GitHub until "commit" is pressed, which writes every change
// as one commit of content/books/reviews.json and so rebuilds the site. The
// draft is kept in this browser, so it is still there after closing the page.
//
// Only someone holding a GitHub token for the repository can commit, so the
// page can be public: without a token it does nothing. The token stays in this
// browser (localStorage) and is only ever sent to api.github.com.
export default function BooksAdmin() {
    // null until the saved token has been read, so the first paint matches the server's.
    const [token, setToken] = useState<string | null>(null);
    const [tokenDraft, setTokenDraft] = useState("");
    const [saved, setSaved] = useState<Reviews>({}); // what is on GitHub
    const [draft, setDraft] = useState<Reviews>({}); // what is being edited here
    const [sha, setSha] = useState<string | null>(null);
    const [loaded, setLoaded] = useState(false); // true once GitHub has been read
    const [status, setStatus] = useState<Status>({ kind: "idle" });

    const entry = (reviews: Reviews, id: string) => reviews[id] ?? EMPTY;
    const changed = BOOKS.filter((b) => !same(entry(draft, b.id), entry(saved, b.id)));

    const load = useCallback(async (t: string) => {
        setStatus({ kind: "loading" });
        try {
            const file = await fetchReviews(t);
            setSaved(file.reviews);
            // Edits left over from last time go on top of what is on GitHub.
            setDraft({ ...file.reviews, ...readDraft() });
            setSha(file.sha);
            setLoaded(true);
            setStatus({ kind: "idle" });
        } catch (e) {
            setStatus({ kind: "error", message: describe(e) });
        }
    }, []);

    // Keep the uncommitted edits in the browser (only once GitHub has been read,
    // so a failed read cannot wipe them). Nothing pending clears them.
    useEffect(() => {
        if (!loaded) return;
        writeDraft(Object.fromEntries(changed.map((b) => [b.id, entry(draft, b.id)])));
    }, [loaded, changed, draft]);

    useEffect(() => {
        const token = readToken();
        setToken(token);
        if (token) void load(token);
    }, [load]);

    // Ask before leaving the page with uncommitted changes.
    useEffect(() => {
        if (!changed.length) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [changed.length]);

    function submitToken(e: FormEvent) {
        e.preventDefault();
        const t = tokenDraft.trim();
        if (!t) return;
        writeToken(t);
        setToken(t);
        setTokenDraft("");
        void load(t);
    }

    function forgetToken() {
        writeToken("");
        setToken("");
        setLoaded(false);
        setSaved({});
        setDraft({});
        setSha(null);
        setStatus({ kind: "idle" });
    }

    const edit = (id: string, change: Partial<Review>) => {
        setDraft((d) => ({ ...d, [id]: { ...entry(d, id), ...change } }));
        // An old "committed" or error line gives way to the count of changes.
        setStatus((s) => (s.kind === "saved" || s.kind === "error" ? { kind: "idle" } : s));
    };

    const discard = () => setDraft(saved);

    // Writes every pending change to GitHub as one commit.
    async function commit() {
        if (!token || !changed.length) return;
        setStatus({ kind: "saving" });
        try {
            setSha(await saveReviews(token, draft, sha, commitMessage(changed.map((b) => b.id))));
            setSaved(draft);
            setStatus({ kind: "saved" });
        } catch (e) {
            setStatus({ kind: "error", message: describe(e) });
            // The file changed under us (e.g. edited elsewhere): pick up the new version.
            if (e instanceof GitHubError && e.status === 409) void load(token);
        }
    }

    // "Rate Norwegian Wood 4/5", "Review Norwegian Wood", "Update books: A, B"...
    function commitMessage(ids: string[]) {
        if (ids.length > 1) return `Update books: ${ids.map((id) => BOOKS.find((b) => b.id === id)?.title ?? id).join(", ")}`;
        const id = ids[0];
        const title = BOOKS.find((b) => b.id === id)?.title ?? id;
        const before = entry(saved, id);
        const after = entry(draft, id);
        const rated = after.rating !== before.rating;
        const reviewed = after.review.trim() !== before.review.trim();
        if (rated && reviewed) return `Rate ${title} ${after.rating}/5 and review it`;
        if (rated) return after.rating ? `Rate ${title} ${after.rating}/5` : `Remove rating for ${title}`;
        return after.review.trim() ? `Review ${title}` : `Remove review of ${title}`;
    }

    if (token === null) return <main className={shelf.page} />;

    if (!token) {
        return (
            <main className={shelf.page}>
                <h1 className={shelf.title} data-selectable>books / admin</h1>
                <p className={styles.text}>
                    To rate and review books, paste a GitHub token. It stays in this browser and is only sent to GitHub,
                    where it is used to commit <code>{REVIEWS_PATH}</code> on {REPO.branch}.
                </p>
                <p className={styles.text}>
                    Make one <a href={TOKEN_URL} target="_blank" rel="noreferrer">here</a>: fine-grained, repository access
                    only {REPO.owner}/{REPO.name}, permission Contents: read and write.
                </p>
                <form className={styles.form} onSubmit={submitToken}>
                    <label className={styles.label} htmlFor="github-token">token</label>
                    <input
                        id="github-token"
                        className={styles.input}
                        type="password"
                        autoComplete="off"
                        spellCheck={false}
                        value={tokenDraft}
                        onChange={(e) => setTokenDraft(e.target.value)}
                    />
                    <button type="submit" className={styles.button} disabled={!tokenDraft.trim()}>
                        save token
                    </button>
                </form>
            </main>
        );
    }

    const busy = status.kind === "saving" || status.kind === "loading";
    const count = changed.length;

    return (
        <main className={shelf.page}>
            <h1 className={shelf.title} data-selectable>books / admin</h1>
            <p className={styles.text}>
                Click a book to set its stars and write the review, then press commit. One commit on {REPO.branch} carries
                every change; the site rebuilds in a minute or two. Edits you have not committed stay in this browser.{" "}
                <button type="button" className={styles.link} onClick={forgetToken}>
                    forget token
                </button>
            </p>
            <div className={styles.bar}>
                <button type="button" className={styles.button} disabled={!count || busy} onClick={() => void commit()}>
                    commit
                </button>
                {count > 0 && (
                    <button type="button" className={styles.link} disabled={busy} onClick={discard}>
                        discard changes
                    </button>
                )}
                <span className={styles.status} aria-live="polite" data-kind={status.kind}>
                    <StatusLine status={status} count={count} />
                </span>
            </div>
            <ul className={shelf.shelf}>
                {BOOKS.map((book, i) => {
                    const e = entry(draft, book.id);
                    const pending = changed.includes(book);
                    return (
                        <li key={book.id}>
                            <BookCard
                                book={book}
                                index={i}
                                rating={e.rating}
                                review={e.review}
                                onRate={(rating) => edit(book.id, { rating })}
                                onReview={(review) => edit(book.id, { review })}
                                pending={pending}
                                onCommit={() => void commit()}
                                onDiscard={discard}
                                status={<StatusLine status={status} count={count} />}
                            />
                        </li>
                    );
                })}
            </ul>
        </main>
    );
}

function StatusLine({ status, count }: { status: Status; count: number }) {
    switch (status.kind) {
        case "idle":
            return count ? <>{count === 1 ? "1 change" : `${count} changes`} not committed yet</> : <>nothing to commit</>;
        case "loading":
            return <>reading from GitHub…</>;
        case "saving":
            return <>committing…</>;
        case "saved":
            return count ? (
                <>{count === 1 ? "1 change" : `${count} changes`} not committed yet</>
            ) : (
                <>
                    committed. the site is rebuilding (
                    <a href={ACTIONS_URL} target="_blank" rel="noreferrer">
                        actions
                    </a>
                    ).
                </>
            );
        case "error":
            return <>{status.message}</>;
    }
}

function describe(e: unknown) {
    if (e instanceof GitHubError) {
        if (e.status === 401) return "GitHub did not accept the token. Forget it and paste a new one.";
        if (e.status === 403) return "The token is not allowed to write this repository (needs Contents: read and write).";
        if (e.status === 409) return "The file changed in the meantime; it has been reloaded. Try again.";
        return `GitHub said: ${e.message} (${e.status})`;
    }
    return e instanceof Error ? e.message : "Something went wrong.";
}
