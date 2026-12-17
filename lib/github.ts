// Reading and writing one file of the repository through the GitHub REST API,
// from the browser. The admin page (components/admin/SiteAdmin.tsx) uses it to
// commit content/site.json.

// Where the site lives on GitHub. Commits go to this branch, and every push to
// it rebuilds the site (.github/workflows/deploy.yml).
export const REPO = { owner: "ej1ng", name: "portfolio", branch: "master" } as const;

const API = `https://api.github.com/repos/${REPO.owner}/${REPO.name}/contents/`;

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

export type GitHubFile = { text: string; sha: string };

// Reads a file. The sha is GitHub's version stamp for the file: it has to be
// sent back when saving, and the save is refused if the file changed in
// between. A missing file (not committed yet) comes back as null.
export async function fetchFile(token: string, path: string): Promise<GitHubFile | null> {
    const response = await fetch(`${API}${path}?ref=${REPO.branch}`, { headers: headers(token), cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) return fail(response);
    const file = await response.json();
    return { text: decode(file.content), sha: file.sha };
}

// Writes the whole file as one commit on the branch. Returns the new sha.
export async function saveFile(token: string, path: string, text: string, sha: string | null, message: string): Promise<string> {
    const body: Record<string, string> = { message, content: encode(text), branch: REPO.branch };
    if (sha) body.sha = sha;
    const response = await fetch(`${API}${path}`, { method: "PUT", headers: headers(token), body: JSON.stringify(body) });
    if (!response.ok) return fail(response);
    return (await response.json()).content.sha;
}
