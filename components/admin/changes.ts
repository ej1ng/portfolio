import type { Book, Site } from "@/lib/site";

// What differs between the committed site and the draft being edited, as a
// list the admin page can count, mark on the page, and turn into a commit message.
export type Change = {
    /** Which piece changed: "home.intro", "nav.2", "work.title", "books.<id>"... */
    key: string;
    /** Short name for the commit message when several things changed: "home intro", "Norwegian Wood". */
    label: string;
    /** The commit message when this is the only change: "Edit home intro", "Rate Norwegian Wood 4/5". */
    sentence: string;
};

const same = (a: string, b: string) => a.trim() === b.trim();
const slug = (text: string) =>
    text
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

export const bookName = (book: Book) => book.title.trim() || "untitled book";

const sameDetails = (a: Book, b: Book) =>
    same(a.title, b.title) &&
    same(a.author, b.author) &&
    a.year === b.year &&
    a.pages === b.pages &&
    a.status === b.status &&
    same(a.subtitle ?? "", b.subtitle ?? "");

export function diffSite(saved: Site, draft: Site): Change[] {
    const out: Change[] = [];
    const text = (key: string, label: string, before: string, after: string) => {
        if (!same(before, after)) out.push({ key, label, sentence: `Edit ${label}` });
    };

    text("site.title", "site title", saved.site.title, draft.site.title);
    text("site.description", "site description", saved.site.description, draft.site.description);
    draft.nav.forEach((link, i) => text(`nav.${i}`, "nav", saved.nav[i]?.label ?? "", link.label));
    text("home.intro", "home intro", saved.home.intro, draft.home.intro);
    for (const page of ["work", "braindump"] as const) {
        text(`${page}.title`, `${page} title`, saved[page].title, draft[page].title);
        text(`${page}.note`, `${page} note`, saved[page].note, draft[page].note);
    }
    text("books.title", "books title", saved.books.title, draft.books.title);

    const before = new Map(saved.books.list.map((b) => [b.id, b]));
    const after = new Set(draft.books.list.map((b) => b.id));
    for (const book of draft.books.list) {
        const key = `books.${book.id}`;
        const name = bookName(book);
        const old = before.get(book.id);
        if (!old) {
            out.push({ key, label: name, sentence: `Add ${name}` });
            continue;
        }
        const rated = old.rating !== book.rating;
        const reviewed = !same(old.review, book.review);
        const covered = (old.cover ?? "") !== (book.cover ?? "");
        const details = !sameDetails(old, book);
        if (!rated && !reviewed && !covered && !details) continue;
        let sentence: string;
        if (details) sentence = rated || reviewed || covered ? `Update ${name}` : `Edit ${name}`;
        else if (covered && !rated && !reviewed) sentence = book.cover ? `Add a cover for ${name}` : `Remove the cover of ${name}`;
        else if (covered) sentence = `Update ${name}`;
        else if (rated && reviewed) sentence = `Rate ${name} ${book.rating}/5 and review it`;
        else if (rated) sentence = book.rating ? `Rate ${name} ${book.rating}/5` : `Remove rating for ${name}`;
        else sentence = book.review.trim() ? `Review ${name}` : `Remove review of ${name}`;
        out.push({ key, label: name, sentence });
    }
    for (const old of saved.books.list) {
        if (!after.has(old.id)) out.push({ key: `books.${old.id}`, label: bookName(old), sentence: `Remove ${bookName(old)}` });
    }
    return out;
}

// "Edit home intro", "Rate Norwegian Wood 4/5", "Update site: home intro, nav, Norwegian Wood"...
export function commitMessage(changes: Change[]): string {
    if (changes.length === 1) return changes[0].sentence;
    const labels = [...new Set(changes.map((c) => c.label))];
    return `Update site: ${labels.join(", ")}`;
}

// The branch a commit goes on, named after what changed: "Rate Norwegian Wood 4/5"
// -> admin/rate-norwegian-wood-4-5. Kept short; a long list of changes is cut off.
export function branchName(changes: Change[]): string {
    const name = slug(commitMessage(changes)).slice(0, 50).replace(/-+$/, "");
    return `admin/${name || "update"}`;
}

// A book added on the admin page starts with a throwaway id (it has no title
// yet). When it is committed the id becomes the title's slug, like the books
// that were added by hand ("norwegian-wood"), so the file reads well.
const NEW_ID = "new-";
export const newBookId = () => `${NEW_ID}${Date.now().toString(36)}`;
/** Added on the admin page and not committed yet. */
export const isNewBook = (book: Book) => book.id.startsWith(NEW_ID);

export function finalizeBooks(site: Site): Site {
    const taken = new Set(site.books.list.filter((b) => !b.id.startsWith(NEW_ID)).map((b) => b.id));
    const list = site.books.list.map((book) => {
        if (!book.id.startsWith(NEW_ID)) return book;
        const base = slug(book.title) || "book";
        let id = base;
        for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
        taken.add(id);
        return { ...book, id };
    });
    return { ...site, books: { ...site.books, list } };
}
