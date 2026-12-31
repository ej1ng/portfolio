// Formatting shared by the pages and the admin page. Nothing here touches the
// file system, so it can be used in the browser too (lib/content.ts cannot).

/** e.g. "Nov 10, 2026". Dates are treated as UTC so they never shift by a day. */
export function formatDate(date: Date | string): string {
    return new Date(date).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
    });
}
