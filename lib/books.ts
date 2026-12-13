// The books on the books page (app/(main)/books/page.tsx). Add a book by adding
// an entry here; the cards and popups are built from this list.
export type Book = {
    /** Used to remember the rating in the browser, so keep it stable once set. */
    id: string;
    title: string;
    author: string;
    /** Year first published. */
    year: number;
    pages: number;
    /** "read", "reading" or "to read". */
    status: "read" | "reading" | "to read";
    /** The title in its original language, shown under the author line in the popup. */
    subtitle?: string;
};

export const BOOKS: Book[] = [
    {
        id: "norwegian-wood",
        title: "Norwegian Wood",
        author: "Haruki Murakami",
        year: 1987,
        pages: 296,
        status: "read",
        subtitle: "ノルウェイの森",
    },
];
