import { z } from "zod";
import siteJson from "@/content/site.json";

// Every word on the site that is not code lives in content/site.json: the nav
// labels, the intro line, each page's title and note, the books with their
// stars, reviews and cover photos (the photos themselves are files under
// public/assets/covers), and the site's title and description. The pages read it
// when the site is built; the admin page (app/(admin)/admin) rewrites it through
// the GitHub API, as a commit on its own branch with a pull request into master.
// Vercel rebuilds the site on every push to master, so a change is live about a
// minute after its pull request is merged.

export const SITE_URL = "https://emilyjing.com";
// Where the file lives in the repository (the admin page commits to this path).
export const SITE_PATH = "content/site.json";

// Contact links from the previous homepage. Not shown anywhere right now;
// kept here so they are easy to bring back.
export const CONTACT_LINKS = {
    linkedin: "https://www.linkedin.com/in/emily-jing-377468246/",
    github: "https://github.com/ej1ng",
    email: "mailto:emily.jing@uwaterloo.ca",
};

export const BOOK_STATUSES = ["read", "reading", "to read"] as const;

// The shape of the file. Every field falls back to something sensible, so a
// hand-edited file with a missing or odd value still builds (and still loads
// in the admin page, where it can be fixed).
const text = (fallback = "") => z.string().catch(fallback);
const count = z.coerce.number().int().min(0).catch(0);

const bookSchema = z.object({
    /** Stable handle for the book; the file is keyed by it, so it does not change once set. */
    id: z.string().min(1),
    title: text(),
    author: text(),
    /** Year first published; 0 when unknown. */
    year: count,
    /** 0 when unknown. */
    pages: count,
    status: z.enum(BOOK_STATUSES).catch("read"),
    /** The title in its original language, shown under the author line in the popup. */
    subtitle: z.string().optional().catch(undefined),
    /** The cover photo's address on the site (/assets/covers/<id>.jpg), uploaded on the admin page; none shows the mock cover. */
    cover: z.string().optional().catch(undefined),
    /** Stars given, 0 (none) to 5. */
    rating: z.coerce.number().int().min(0).max(5).catch(0),
    /** What I wrote about it; empty if nothing yet. */
    review: text(),
});

// A list where one broken entry is dropped instead of taking the whole list with it.
const list = <T extends z.ZodType>(item: T) =>
    z
        .array(z.unknown())
        .catch([])
        .transform((items) => items.flatMap((raw) => (item.safeParse(raw).success ? [item.parse(raw)] : [])) as z.output<T>[]);

const navLinkSchema = z.object({ label: text(), href: z.string().min(1) });

const pageSchema = (title: string) => z.object({ title: text(title), note: text("coming soon") }).catch({ title, note: "coming soon" });

export const siteSchema = z.object({
    site: z
        .object({
            title: text("Emily Jing"),
            description: text(),
        })
        .catch({ title: "Emily Jing", description: "" }),
    nav: list(navLinkSchema),
    home: z.object({ intro: text() }).catch({ intro: "" }),
    work: pageSchema("work"),
    braindump: pageSchema("braindump"),
    books: z
        .object({
            title: text("books"),
            list: list(bookSchema),
        })
        .catch({ title: "books", list: [] }),
});

export type Site = z.output<typeof siteSchema>;
export type Book = Site["books"]["list"][number];
export type NavLink = Site["nav"][number];
export type PageKey = "work" | "braindump";

/** Reads whatever is in the file into a complete Site, filling in anything missing. */
export function parseSite(raw: unknown): Site {
    const result = siteSchema.safeParse(raw && typeof raw === "object" ? raw : {});
    return result.success ? result.data : siteSchema.parse({});
}

/**
 * The file as it is written: fixed key order, trimmed text, no empty extras,
 * four-space indent. The same input always gives the same text, so a commit
 * only touches the lines that changed.
 */
export function serializeSite(site: Site): string {
    const tidy = {
        site: { title: site.site.title.trim(), description: site.site.description.trim() },
        nav: site.nav.map((link) => ({ label: link.label.trim(), href: link.href })),
        home: { intro: site.home.intro.trim() },
        work: { title: site.work.title.trim(), note: site.work.note.trim() },
        braindump: { title: site.braindump.title.trim(), note: site.braindump.note.trim() },
        books: {
            title: site.books.title.trim(),
            list: site.books.list.map((book) => ({
                id: book.id,
                title: book.title.trim(),
                author: book.author.trim(),
                year: book.year,
                pages: book.pages,
                status: book.status,
                ...(book.subtitle?.trim() ? { subtitle: book.subtitle.trim() } : {}),
                ...(book.cover ? { cover: book.cover } : {}),
                rating: book.rating,
                review: book.review.trim(),
            })),
        },
    };
    return JSON.stringify(tidy, null, 4) + "\n";
}

/** The site's content, as it was when the site was built. */
export const SITE: Site = parseSite(siteJson);

export const SITE_TITLE = SITE.site.title;
export const SITE_DESCRIPTION = SITE.site.description;
