import type { Metadata } from "next";
import BookShelf from "@/components/books/BookShelf";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: SITE.books.title };

// The books, their stars and reviews are all written in content/site.json
// (books), which the admin page (app/(admin)/admin) edits.
export default function BooksPage() {
    return <BookShelf title={SITE.books.title} books={SITE.books.list} />;
}
