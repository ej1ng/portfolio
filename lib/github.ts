// Reading and writing one file of the repository through the GitHub REST API,
// from the browser, and opening a pull request for the change. The admin page
// (components/admin/SiteAdmin.tsx) uses it to commit content/site.json.

// Where the site lives on GitHub. `branch` is the live branch: the admin reads
// from it, and every push to it rebuilds the site (.github/workflows/deploy.yml).
// Commits from the admin go on a branch of their own, with a pull request into
// this one, so a change goes live when the pull request is merged.
export const REPO = { owner: "ej1ng", name: "portfolio", branch: "master" } as const;

const API = `https://api.github.com/repos/${REPO.owner}/${REPO.name}/`;

export class GitHubError extends Error {
    constructor(
        public status: number,
        message: string,
    ) {
        super(message);
    }
}

// Minimal headers for the GitHub REST API. The token is a fine-grained personal
// access token with "Contents: read and write" and "Pull requests: read and
// write" on this one repository.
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

async function call(token: string, path: string, init: RequestInit = {}) {
    const response = await fetch(`${API}${path}`, { ...init, headers: headers(token), cache: "no-store" });
    if (!response.ok) return fail(response);
    return response.json();
}

export type GitHubFile = { text: string; sha: string };

// Reads a file from a branch (the live one unless told otherwise). The sha is
// GitHub's version stamp for the file: it has to be sent back when saving, and
// the save is refused if the file changed in between. A missing file (not
// committed yet) comes back as null.
export async function fetchFile(token: string, path: string, branch: string = REPO.branch): Promise<GitHubFile | null> {
    const response = await fetch(`${API}contents/${path}?ref=${encodeURIComponent(branch)}`, { headers: headers(token), cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) return fail(response);
    const file = await response.json();
    return { text: decode(file.content), sha: file.sha };
}

// Writes the whole file as one commit on the branch. Returns the new sha.
export async function saveFile(token: string, path: string, text: string, sha: string | null, message: string, branch: string): Promise<string> {
    const body: Record<string, string> = { message, content: encode(text), branch };
    if (sha) body.sha = sha;
    const result = await call(token, `contents/${path}`, { method: "PUT", body: JSON.stringify(body) });
    return result.content.sha;
}

// The commit a branch is at right now.
export async function branchTip(token: string, branch: string): Promise<string> {
    const ref = await call(token, `git/ref/heads/${encodeURIComponent(branch)}`);
    return ref.object.sha;
}

// Makes a new branch starting at a commit. Returns false if a branch with
// that name already exists (and makes nothing), so the caller can try another name.
export async function createBranch(token: string, name: string, sha: string): Promise<boolean> {
    try {
        await call(token, "git/refs", { method: "POST", body: JSON.stringify({ ref: `refs/heads/${name}`, sha }) });
        return true;
    } catch (e) {
        if (e instanceof GitHubError && e.status === 422 && /already exists/i.test(e.message)) return false;
        throw e;
    }
}

export type PullRequest = { number: number; branch: string; url: string };

// Opens a pull request from a branch into the live branch.
export async function openPullRequest(token: string, branch: string, title: string, body: string): Promise<PullRequest> {
    const pr = await call(token, "pulls", {
        method: "POST",
        body: JSON.stringify({ head: branch, base: REPO.branch, title, body }),
    });
    return { number: pr.number, branch, url: pr.html_url };
}

// Whether a pull request is still open (false once merged or closed, or if it is gone).
export async function pullRequestOpen(token: string, number: number): Promise<boolean> {
    try {
        const pr = await call(token, `pulls/${number}`);
        return pr.state === "open";
    } catch (e) {
        if (e instanceof GitHubError && e.status === 404) return false;
        throw e;
    }
}
