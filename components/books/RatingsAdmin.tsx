"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import BookCard from "./BookCard";
import { BOOKS } from "@/lib/books";
import { GitHubError, REPO, RATINGS_PATH, fetchRatings, saveRatings, type Ratings } from "@/lib/ratings";
import shelf from "./Books.module.css";
import styles from "./RatingsAdmin.module.css";

// The browser remembers the token under this key.
const TOKEN_KEY = "github-token";
const ACTIONS_URL = `https://github.com/${REPO.owner}/${REPO.name}/actions`;
const TOKEN_URL = "https://github.com/settings/personal-access-tokens/new";

type Status =
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "saving"; title: string }
    | { kind: "saved"; title: string }
    | { kind: "error"; message: string };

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

// The private side of the books page. It is the same shelf, but the stars in
// each popup can be clicked, and a click commits the new rating to
// content/books/ratings.json on GitHub, which rebuilds the site.
//
// Only someone holding a GitHub token for the repository can save, so the page
// can be public: without a token it does nothing. The token stays in this
// browser (localStorage) and is only ever sent to api.github.com.
export default function RatingsAdmin() {
    // null until the saved token has been read, so the first paint matches the server's.
    const [token, setToken] = useState<string | null>(null);
    const [draft, setDraft] = useState("");
    const [ratings, setRatings] = useState<Ratings>({});
    const [sha, setSha] = useState<string | null>(null);
    const [status, setStatus] = useState<Status>({ kind: "idle" });

    const load = useCallback(async (t: string) => {
        setStatus({ kind: "loading" });
        try {
            const file = await fetchRatings(t);
            setRatings(file.ratings);
            setSha(file.sha);
            setStatus({ kind: "idle" });
        } catch (e) {
            setStatus({ kind: "error", message: describe(e) });
        }
    }, []);

    useEffect(() => {
        const saved = readToken();
        setToken(saved);
        if (saved) void load(saved);
    }, [load]);

    function submitToken(e: FormEvent) {
        e.preventDefault();
        const t = draft.trim();
        if (!t) return;
        writeToken(t);
        setToken(t);
        setDraft("");
        void load(t);
    }

    function forgetToken() {
        writeToken("");
        setToken("");
        setRatings({});
        setSha(null);
        setStatus({ kind: "idle" });
    }

    async function rate(id: string, title: string, value: number) {
        if (!token) return;
        const next = { ...ratings };
        if (value) next[id] = value;
        else delete next[id];
        const previous = ratings;
        setRatings(next); // show the new rating straight away
        setStatus({ kind: "saving", title });
        try {
            const message = value ? `Rate ${title} ${value}/5` : `Remove rating for ${title}`;
            setSha(await saveRatings(token, next, sha, message));
            setStatus({ kind: "saved", title });
        } catch (e) {
            setRatings(previous);
            setStatus({ kind: "error", message: describe(e) });
            // The file changed under us (e.g. edited elsewhere): pick up the new version.
            if (e instanceof GitHubError && e.status === 409) void load(token);
        }
    }

    if (token === null) return <main className={shelf.page} />;

    if (!token) {
        return (
            <main className={shelf.page}>
                <h1 className={shelf.title} data-selectable>books / admin</h1>
                <p className={styles.text}>
                    To rate books, paste a GitHub token. It stays in this browser and is only sent to GitHub, where it is
                    used to commit <code>{RATINGS_PATH}</code> on {REPO.branch}.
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
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                    />
                    <button type="submit" className={styles.button} disabled={!draft.trim()}>
                        save token
                    </button>
                </form>
            </main>
        );
    }

    return (
        <main className={shelf.page}>
            <h1 className={shelf.title} data-selectable>books / admin</h1>
            <p className={styles.text}>
                Click a book and set its stars. Each click is a commit on {REPO.branch}; the site rebuilds in a minute or
                two.{" "}
                <button type="button" className={styles.link} onClick={forgetToken}>
                    forget token
                </button>
            </p>
            <p className={styles.status} aria-live="polite" data-kind={status.kind}>
                <StatusLine status={status} />
            </p>
            <ul className={shelf.shelf}>
                {BOOKS.map((book, i) => (
                    <li key={book.id}>
                        <BookCard
                            book={book}
                            index={i}
                            rating={ratings[book.id] ?? 0}
                            onRate={(value) => void rate(book.id, book.title, value)}
                        />
                    </li>
                ))}
            </ul>
        </main>
    );
}

function StatusLine({ status }: { status: Status }) {
    switch (status.kind) {
        case "idle":
            return <>ready</>;
        case "loading":
            return <>reading ratings from GitHub…</>;
        case "saving":
            return <>saving {status.title}…</>;
        case "saved":
            return (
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
        if (e.status === 409) return "The ratings file changed in the meantime; it has been reloaded. Try again.";
        return `GitHub said: ${e.message} (${e.status})`;
    }
    return e instanceof Error ? e.message : "Something went wrong.";
}
