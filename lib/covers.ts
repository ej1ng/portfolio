// Book covers: a photo uploaded on the admin page for each book, which fills
// the book's rectangle on the shelf instead of the mock cover.
//
// While a photo is only in the admin's draft it is a data: URL (the image
// itself, shrunk and as JPEG). When the draft is committed the admin uploads
// it to public/assets/covers/<book id>.jpg and the book's `cover` becomes that
// file's address on the site. Nothing here touches the file system, so the
// browser can use it.

export const COVER_DIR = "assets/covers";
export const coverPath = (bookId: string) => `/${COVER_DIR}/${bookId}.jpg`;
export const isPendingCover = (cover: string | undefined): cover is string => Boolean(cover?.startsWith("data:"));

// Covers are shown at most about 210px wide, so this is plenty, and keeps each
// file to a few tens of kilobytes in the repository and in the browser's draft.
const MAX_HEIGHT = 900;
const QUALITY = 0.85;

// Reads a chosen image file and returns it as a JPEG data: URL, no taller than
// MAX_HEIGHT. Photos straight from a phone are many megabytes; this is not.
export async function readCover(file: File): Promise<string> {
    if (!file.type.startsWith("image/")) throw new Error("That is not an image file.");
    const bitmap = await createImageBitmap(file);
    try {
        const scale = Math.min(1, MAX_HEIGHT / bitmap.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("The browser could not draw the image.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/jpeg", QUALITY);
    } finally {
        bitmap.close();
    }
}

// The base64 part of a data: URL, as the GitHub API wants a file's bytes.
export function dataUrlBase64(dataUrl: string): string {
    const comma = dataUrl.indexOf(",");
    if (comma < 0 || !/;base64$/i.test(dataUrl.slice(0, comma))) throw new Error("Not a base64 data URL.");
    return dataUrl.slice(comma + 1);
}
