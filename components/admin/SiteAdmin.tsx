"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import BookCard from "@/components/books/BookCard";
import { NoteList, type NoteSummary } from "@/components/braindump/BraindumpList";
import Wordmark from "@/components/Wordmark";
import { GitHubError, REPO, branchTip, createBranch, deleteBranch, fetchFile, openPullRequest, pullRequestOpen, saveFile, type PullRequest } from "@/lib/github";
import { SITE, SITE_PATH, parseSite, serializeSite, type Book, type PageKey, type Site } from "@/lib/site";
import { branchName, commitMessage, diffSite, finalizeBooks, isNewBook, newBookId } from "./changes";
import BraindumpSync from "./BraindumpSync";
import EditableText from "./EditableText";
import Preview from "./Preview";
import { loadStagedNotes } from "./stagedNotes";
import { uploadCovers } from "./covers";
import shelf from "@/components/books/Books.module.css";
import styles from "./SiteAdmin.module.css";

// The browser remembers the token under this key...
const TOKEN_KEY = "github-token";
// ...and uncommitted edits under this one, so they survive closing the page...
const DRAFT_KEY = "site-draft";
// ...and the pull request the last commit opened, until it is merged.
const PR_KEY = "site-pull-request";
const TOKEN_URL = "https://github.com/settings/personal-access-tokens/new";

type Status =
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "saving" }
    /** Just committed: `opened` if this commit opened the pull request, else it was added to the open one. */
    | { kind: "saved"; opened: boolean }
    | { kind: "error"; message: string };

// The draft kept in the browser, with the version of the file it was based on.
type Draft = { sha: string | null; site: Site };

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

function readDraft(): Draft | null {
    try {
        const parsed = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
        if (!parsed || typeof parsed !== "object" || !("site" in parsed)) return null;
        return { sha: typeof parsed.sha === "string" ? parsed.sha : null, site: parseSite(parsed.site) };
    } catch {
        return null;
    }
}

function writeDraft(draft: Draft | null) {
    try {
        if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        else localStorage.removeItem(DRAFT_KEY);
    } catch {
        /* storage blocked: edits last until the page is left */
    }
}

function readPullRequest(): PullRequest | null {
    try {
        const parsed = JSON.parse(localStorage.getItem(PR_KEY) ?? "null");
        if (!parsed || typeof parsed.number !== "number" || typeof parsed.branch !== "string" || typeof parsed.url !== "string") return null;
        return { number: parsed.number, branch: parsed.branch, url: parsed.url };
    } catch {
        return null;
    }
}

function writePullRequest(pr: PullRequest | null) {
    try {
        if (pr) localStorage.setItem(PR_KEY, JSON.stringify(pr));
        else localStorage.removeItem(PR_KEY);
    } catch {
        /* storage blocked: the pull request is forgotten when the page is left */
    }
}

// The private side of the site. Every page's text is laid out here in its own
// style and can be typed into where it stands; the books open the same popup
// as on the books page, with everything in it editable. The edits are a draft:
// nothing reaches GitHub until "commit" is pressed, which writes every change
// as one commit of content/site.json on a branch named after the change
// (admin/rate-norwegian-wood-4-5) and opens a pull request for it. Merging the
// pull request rebuilds the site. While it is open, the admin reads from and
// commits to its branch, so further edits join the same pull request; once it
// is merged or closed the branch is deleted. The draft is kept in this browser,
// so it is still there after closing the page.
//
// Only someone holding a GitHub token for the repository can commit, so the
// page can be public: without a token it does nothing. The token stays in this
// browser (localStorage) and is only ever sent to api.github.com.
//
// `notes` are the braindump notes the site was built with (app/(admin)/admin/page.tsx
// reads them at build time): the braindump section and the preview show them
// as the site does. The notes themselves are not edited here; they come from
// the vault through the section's update and commit buttons.
export default function SiteAdmin({ notes }: { notes: NoteSummary[] }) {
    // null until the saved token has been read, so the first paint matches the server's.
    const [token, setToken] = useState<string | null>(null);
    const [tokenDraft, setTokenDraft] = useState("");
    const [saved, setSaved] = useState<Site>(SITE); // what is on GitHub
    const [draft, setDraft] = useState<Site>(SITE); // what is being edited here
    const [sha, setSha] = useState<string | null>(null);
    const [loaded, setLoaded] = useState(false); // true once GitHub has been read
    const [stale, setStale] = useState(false); // the draft was made on an older version of the file
    const [pr, setPr] = useState<PullRequest | null>(null); // the open pull request from the admin, if any
    const [status, setStatus] = useState<Status>({ kind: "idle" });
    const [justAdded, setJustAdded] = useState<string | null>(null); // a book whose popup should open at once
    const [previewOpen, setPreviewOpen] = useState(false);
    const [staged, setStaged] = useState<NoteSummary[] | null>(null); // notes waiting on the preview branch, if any

    const changes = useMemo(() => (loaded ? diffSite(saved, draft) : []), [loaded, saved, draft]);
    const pending = (key: string) => changes.some((c) => c.key === key);

    const load = useCallback(async (t: string) => {
        setStatus({ kind: "loading" });
        try {
            // A pull request left open by an earlier commit: keep working on its branch.
            // Once it has been merged (or closed) the live branch is read instead.
            let open = readPullRequest();
            if (open && !(await pullRequestOpen(t, open.number))) {
                // Merged or closed on GitHub, so its branch has done its job; it
                // may already be gone. Failing to delete it is no reason to stop.
                await deleteBranch(t, open.branch).catch(() => undefined);
                open = null;
            }
            writePullRequest(open);
            setPr(open);
            const file = await fetchFile(t, SITE_PATH, open?.branch);
            // No file yet (not committed on this branch): start from what the site was built with.
            const current = file ? parseSite(JSON.parse(file.text)) : SITE;
            const fileSha = file?.sha ?? null;
            // Edits left over from last time go on top of what is on GitHub.
            const stored = readDraft();
            setSaved(current);
            setDraft(stored ? stored.site : current);
            setStale(stored !== null && stored.sha !== fileSha);
            setSha(fileSha);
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
        writeDraft(changes.length ? { sha, site: draft } : null);
    }, [loaded, changes, draft, sha]);

    useEffect(() => {
        const token = readToken();
        setToken(token);
        if (token) void load(token);
    }, [load]);

    // Ask before leaving the page with uncommitted changes.
    useEffect(() => {
        if (!changes.length) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [changes.length]);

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
        setSaved(SITE);
        setDraft(SITE);
        setSha(null);
        setStale(false);
        setPr(null);
        setStatus({ kind: "idle" });
    }

    // Every edit goes through here: it changes the draft, and an old "committed"
    // or error line gives way to the count of changes.
    const update = (change: (site: Site) => Site) => {
        setDraft(change);
        setStatus((s) => (s.kind === "saved" || s.kind === "error" ? { kind: "idle" } : s));
    };
    const editSite = (change: Partial<Site["site"]>) => update((d) => ({ ...d, site: { ...d.site, ...change } }));
    const editNav = (i: number, label: string) => update((d) => ({ ...d, nav: d.nav.map((l, j) => (j === i ? { ...l, label } : l)) }));
    const editIntro = (intro: string) => update((d) => ({ ...d, home: { intro } }));
    const editPage = (page: PageKey, change: Partial<Site[PageKey]>) => update((d) => ({ ...d, [page]: { ...d[page], ...change } }));
    const editBooksTitle = (title: string) => update((d) => ({ ...d, books: { ...d.books, title } }));
    const editBook = (id: string, change: Partial<Book>) =>
        update((d) => ({ ...d, books: { ...d.books, list: d.books.list.map((b) => (b.id === id ? { ...b, ...change } : b)) } }));
    const removeBook = (id: string) => update((d) => ({ ...d, books: { ...d.books, list: d.books.list.filter((b) => b.id !== id) } }));
    const addBook = () => {
        const book: Book = { id: newBookId(), title: "", author: "", year: 0, pages: 0, status: "to read", rating: 0, review: "" };
        setJustAdded(book.id);
        update((d) => ({ ...d, books: { ...d.books, list: [...d.books.list, book] } }));
    };

    const discard = () => {
        setDraft(saved);
        setStale(false);
    };

    // Writes every pending change to GitHub as one commit. The first commit makes
    // a branch named after the change and opens a pull request; while that is
    // open, later commits go onto the same branch.
    async function commit() {
        if (!token || !changes.length) return;
        if (draft.books.list.some((b) => !b.title.trim())) {
            setStatus({ kind: "error", message: "Every book needs a title before committing." });
            return;
        }
        const bare = draft.books.list.find((b) => isNewBook(b) && (!b.author.trim() || !b.cover));
        if (bare) {
            setStatus({ kind: "error", message: `${bare.title.trim()} needs an author and a cover photo before committing.` });
            return;
        }
        setStatus({ kind: "saving" });
        try {
            const message = commitMessage(changes);
            let target = pr;
            if (!target) {
                // A new branch off the live branch's current commit. If the name is
                // taken (the same change made before, its pull request closed without
                // merging), number it.
                const tip = await branchTip(token, REPO.branch);
                if (!tip) throw new GitHubError(404, `There is no ${REPO.branch} branch.`);
                const base = branchName(changes);
                let branch = base;
                for (let n = 2; !(await createBranch(token, branch, tip)); n++) branch = `${base}-${n}`;
                target = { number: 0, branch, url: "" }; // no pull request yet; opened below
            }
            // New cover photos go up first, one commit each, so site.json can point at them.
            const final = await uploadCovers(token, finalizeBooks(draft), target.branch);
            await saveFile(token, SITE_PATH, serializeSite(final), sha, message, target.branch);
            if (!target.number) {
                const body = changes.map((c) => `- ${c.sentence}`).join("\n");
                target = await openPullRequest(token, target.branch, message, body);
                writePullRequest(target);
                setPr(target);
            }
            // The file's sha on the branch is now whatever this commit wrote.
            const written = await fetchFile(token, SITE_PATH, target.branch);
            setSha(written?.sha ?? null);
            setSaved(final);
            setDraft(final);
            setStale(false);
            setStatus({ kind: "saved", opened: target !== pr });
        } catch (e) {
            setStatus({ kind: "error", message: describe(e) });
            // The file changed under us (e.g. edited elsewhere): pick up the new version.
            if (e instanceof GitHubError && e.status === 409) void load(token);
        }
    }

    if (token === null) return <main className={styles.page} />;

    if (!token) {
        return (
            <main className={styles.page}>
                <h1 className={styles.title} data-selectable>admin</h1>
                <p className={styles.text}>
                    To edit the site, paste a GitHub token. It stays in this browser and is only sent to GitHub, where
                    it is used to commit <code>{SITE_PATH}</code> and open a pull request into {REPO.branch}.
                </p>
                <p className={styles.text}>
                    Make one <a href={TOKEN_URL} target="_blank" rel="noreferrer">here</a>: fine-grained, repository access
                    only {REPO.owner}/{REPO.name}, permissions Contents: read and write (to commit), Pull requests: read
                    and write (to open the pull request) and Actions: read and write (for the braindump update button).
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

    // The preview opens at once with the site's notes; if the update button has
    // staged newer ones they take their place as soon as GitHub has sent them.
    async function openPreview() {
        setPreviewOpen(true);
        if (!token) return;
        try {
            setStaged(await loadStagedNotes(token));
        } catch {
            setStaged(null); // the site's notes will do
        }
    }

    const busy = status.kind === "saving" || status.kind === "loading";
    const count = changes.length;
    const statusLine = <StatusLine status={status} count={count} stale={stale} pr={pr} />;

    return (
        <main className={styles.page}>
            <h1 className={styles.title} data-selectable>admin</h1>
            <p className={styles.text}>
                Everything below is the site&apos;s text, page by page, as it looks on the site. Click any of it to change
                it, press preview to see the pages with the changes in, then press commit. That makes one commit with
                every change, on a branch named after it, and opens a pull request into {REPO.branch}; merge it on GitHub
                and the site rebuilds in a minute or two. Until it is merged, further commits join the same pull
                request. Edits you have not committed stay in this browser.{" "}
                <button type="button" className={styles.link} onClick={forgetToken}>
                    forget token
                </button>
            </p>
            <div className={styles.bar}>
                <button type="button" className={styles.button} disabled={!count || busy} onClick={() => void commit()}>
                    commit
                </button>
                <button type="button" className={styles.button} disabled={!loaded} onClick={() => void openPreview()}>
                    preview
                </button>
                {count > 0 && (
                    <button type="button" className={styles.link} disabled={busy} onClick={discard}>
                        discard changes
                    </button>
                )}
                <span className={styles.status} aria-live="polite" data-kind={status.kind}>
                    {statusLine}
                </span>
            </div>

            {loaded && (
                <>
                    <Preview site={draft} notes={staged ?? notes} staged={staged !== null} open={previewOpen} onClose={() => setPreviewOpen(false)} />
                    <section className={styles.section}>
                        <h2 className={styles.heading}>
                            site <span className={styles.hint}>the browser tab, search engines and the rss feed</span>
                        </h2>
                        <div className={styles.fieldRow}>
                            <span className={styles.fieldLabel}>title</span>
                            <EditableText
                                value={draft.site.title}
                                onChange={(title) => editSite({ title })}
                                label="site title"
                                pending={pending("site.title")}
                            />
                        </div>
                        <div className={styles.fieldRow}>
                            <span className={styles.fieldLabel}>description</span>
                            <EditableText
                                value={draft.site.description}
                                onChange={(description) => editSite({ description })}
                                label="site description"
                                multiline
                                className={styles.description}
                                pending={pending("site.description")}
                            />
                        </div>
                    </section>

                    <section className={styles.section}>
                        <h2 className={styles.heading}>
                            nav <span className={styles.hint}>the links at the top of every page</span>
                        </h2>
                        <ul className={styles.navRow}>
                            {draft.nav.map((link, i) => (
                                <li key={link.href} className={styles.navItem}>
                                    <EditableText
                                        value={link.label}
                                        onChange={(label) => editNav(i, label)}
                                        label={`nav link to ${link.href}`}
                                        pending={pending(`nav.${i}`)}
                                    />
                                    <span className={styles.path}>{link.href}</span>
                                </li>
                            ))}
                        </ul>
                    </section>

                    {/* The name, drawn smaller than on the home page, with the intro line under it */}
                    <section className={styles.section} style={{ "--wordmark-width": "clamp(160px, 20vw, 300px)" } as CSSProperties}>
                        <h2 className={styles.heading}>/</h2>
                        <Wordmark />
                        <EditableText
                            value={draft.home.intro}
                            onChange={editIntro}
                            label="intro line"
                            multiline
                            className={styles.intro}
                            pending={pending("home.intro")}
                        />
                    </section>

                    {(["work", "braindump"] as const).map((page) => (
                        <section key={page} className={styles.section}>
                            <h2 className={styles.heading}>/{page}</h2>
                            <EditableText
                                value={draft[page].title}
                                onChange={(title) => editPage(page, { title })}
                                label={`${page} page title`}
                                className={styles.pageTitle}
                                pending={pending(`${page}.title`)}
                            />
                            {page === "braindump" && notes.length > 0 ? (
                                // As on the site: the notes take the place of the page's note
                                // while there are any. They come from the vault, not from here.
                                <NoteList notes={notes} />
                            ) : (
                                <EditableText
                                    value={draft[page].note}
                                    onChange={(note) => editPage(page, { note })}
                                    label={`${page} page note`}
                                    multiline
                                    placeholder="(no note)"
                                    className={styles.pageNote}
                                    pending={pending(`${page}.note`)}
                                />
                            )}
                            {page === "braindump" && <BraindumpSync token={token} />}
                        </section>
                    ))}

                    <section className={styles.section}>
                        <h2 className={styles.heading}>/books</h2>
                        <EditableText
                            value={draft.books.title}
                            onChange={editBooksTitle}
                            label="books page title"
                            className={styles.pageTitle}
                            pending={pending("books.title")}
                        />
                        <ul className={shelf.shelf}>
                            {draft.books.list.map((book, i) => (
                                <li key={book.id}>
                                    <BookCard
                                        book={book}
                                        index={i}
                                        onEdit={(change) => editBook(book.id, change)}
                                        onRemove={() => removeBook(book.id)}
                                        pending={pending(`books.${book.id}`)}
                                        onCommit={() => void commit()}
                                        onDiscard={discard}
                                        status={statusLine}
                                        openAtFirst={book.id === justAdded}
                                    />
                                </li>
                            ))}
                            <li>
                                <button type="button" className={styles.addBook} onClick={addBook}>
                                    + add a book
                                </button>
                            </li>
                        </ul>
                    </section>
                </>
            )}
        </main>
    );
}

function StatusLine({ status, count, stale, pr }: { status: Status; count: number; stale: boolean; pr: PullRequest | null }) {
    const link = pr && (
        <a href={pr.url} target="_blank" rel="noreferrer">
            pull request #{pr.number}
        </a>
    );
    const pendingLine = (
        <>
            {count === 1 ? "1 change" : `${count} changes`} not committed yet
            {pr && <> (a commit adds them to {link})</>}
            {stale && <> (made on an older version of the file than the one on GitHub now, which a commit will replace)</>}
        </>
    );
    switch (status.kind) {
        case "idle":
            if (count) return pendingLine;
            return pr ? <>nothing to commit. {link} is waiting to be merged.</> : <>nothing to commit</>;
        case "loading":
            return <>reading from GitHub…</>;
        case "saving":
            return <>committing…</>;
        case "saved":
            if (count) return pendingLine;
            return status.opened ? <>committed and {link} opened. merge it and the site rebuilds.</> : <>committed to {link}. merge it and the site rebuilds.</>;
        case "error":
            return <>{status.message}</>;
    }
}

function describe(e: unknown) {
    if (e instanceof GitHubError) {
        if (e.status === 401) return "GitHub did not accept the token. Forget it and paste a new one.";
        if (e.status === 403) return "The token is not allowed to do that here (it needs Contents, Pull requests and Actions, all read and write).";
        if (e.status === 409) return "The file changed in the meantime; it has been reloaded. Try again.";
        return `GitHub said: ${e.message} (${e.status})`;
    }
    if (e instanceof SyntaxError) return `The file on GitHub is not valid JSON: ${e.message}`;
    return e instanceof Error ? e.message : "Something went wrong.";
}
