import { coverPath, dataUrlBase64, isPendingCover } from "@/lib/covers";
import { saveBinaryFile } from "@/lib/github";
import type { Site } from "@/lib/site";
import { bookName } from "./changes";

// Uploads every cover that is still only in the draft (a data: URL) to the
// branch, one commit each, and returns the site with those books pointing at
// the uploaded files instead. Done just before site.json is committed, after
// finalizeBooks has given new books their real ids (the file is named by it).
export async function uploadCovers(token: string, site: Site, branch: string): Promise<Site> {
    const list = [];
    for (const book of site.books.list) {
        if (!isPendingCover(book.cover)) {
            list.push(book);
            continue;
        }
        const path = coverPath(book.id);
        await saveBinaryFile(token, `public${path}`, dataUrlBase64(book.cover), `Add a cover for ${bookName(book)}`, branch);
        list.push({ ...book, cover: path });
    }
    return { ...site, books: { ...site.books, list } };
}
