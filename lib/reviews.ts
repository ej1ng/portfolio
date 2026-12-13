// What I think of each book: stars (1 to 5) and a written review. They live in
// content/books/reviews.json, which the books page reads at build time and the
// admin page (app/(main)/admin) rewrites through the GitHub API. Every push to
// master rebuilds the site, so a saved change is live a minute or two later.

export type Review = { rating: number; review: string };
export type Reviews = Record<string, Review>;

// Where the file lives on GitHub.
export const REPO = { owner: "ej1ng", name: "portfolio", branch: "master" } as const;
export const REVIEWS_PATH = "content/books/reviews.json";

const API = `https://api.github.com/repos/${REPO.owner}/${REPO.name}/contents/${REVIEWS_PATH}`;

export class GitHubError extends Error {
    constructor(
        public status: number,
        message: string,
    ) {
        super(message);
    }
}

// Minimal headers for the GitHub REST API. The token is a fine-grained personal
// access token with "Contents: read and write" on this one repository.
function headers(token: string) {
    return {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    };
}

// The API carries file contents as base64. These two turn UTF-8 text into that
// and back (btoa/atob on their own only handle Latin-1).
function encode(text: string) {
    const bytes = new TextEncoder().encode(text);
    return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
}
function decode(base64: string) {
    const bytes = Uint8Array.from(atob(base64.replace(/\s/g, "")), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
}

async function fail(response: Response): Promise<never> {
    let message = response.statusText;
    try {
        message = (await response.json()).message ?? message;
    } catch {
        /* no JSON body */
    }
    throw new GitHubError(response.status, message);
}

// Makes sure every entry has both fields, whatever is in the file.
function tidy(raw: unknown): Reviews {
    const out: Reviews = {};
    if (!raw || typeof raw !== "object") return out;
    for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
        const v = (value ?? {}) as Partial<Review>;
        const rating = Number(v.rating);
        out[id] = {
            rating: rating >= 1 && rating <= 5 ? Math.round(rating) : 0,
            review: typeof v.review === "string" ? v.review : "",
        };
    }
    return out;
}

// Reads the reviews file. The sha is GitHub's version stamp for the file: it
// has to be sent back when saving, and the save is refused if the file changed
// in between. A missing file (not committed yet) counts as empty.
export async function fetchReviews(token: string): Promise<{ reviews: Reviews; sha: string | null }> {
    const response = await fetch(`${API}?ref=${REPO.branch}`, { headers: headers(token), cache: "no-store" });
    if (response.status === 404) return { reviews: {}, sha: null };
    if (!response.ok) return fail(response);
    const file = await response.json();
    return { reviews: tidy(JSON.parse(decode(file.content))), sha: file.sha };
}

// Writes the whole reviews file as one commit on master. Returns the new sha.
export async function saveReviews(token: string, reviews: Reviews, sha: string | null, message: string): Promise<string> {
    // Sorted keys and no empty entries, so the file only changes where something did.
    const sorted = Object.fromEntries(
        Object.keys(reviews)
            .sort()
            .filter((k) => reviews[k].rating || reviews[k].review.trim())
            .map((k) => [k, { rating: reviews[k].rating, review: reviews[k].review.trim() }]),
    );
    const body: Record<string, string> = {
        message,
        content: encode(JSON.stringify(sorted, null, 4) + "\n"),
        branch: REPO.branch,
    };
    if (sha) body.sha = sha;
    const response = await fetch(API, { method: "PUT", headers: headers(token), body: JSON.stringify(body) });
    if (!response.ok) return fail(response);
    return (await response.json()).content.sha;
}
