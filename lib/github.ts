// The GitHub REST API from the browser: reading and writing one file of the
// repository and opening a pull request for the change (the admin page,
// components/admin/SiteAdmin.tsx, commits content/site.json with it), and
// running a workflow and moving its branch onto the live one (the braindump
// "update" and "commit" buttons, components/admin/BraindumpSync.tsx).

// Where the site lives on GitHub. `branch` is the live branch: Vercel rebuilds
// the site on every push to it. Nothing commits to it directly from here:
// text edits go on a branch of their own with a pull request, and the
// braindump sync goes on a preview branch; each goes live when it is merged.
export const REPO = { owner: "ej1ng", name: "portfolio", branch: "master" } as const;

const API = `https://api.github.com/repos/${REPO.owner}/${REPO.name}/`;
const CONTENTS = `${API}contents/`;

export class GitHubError extends Error {
    constructor(
        public status: number,
        message: string,
    ) {
        super(message);
    }
}

// Minimal headers for the GitHub REST API. The token is a fine-grained personal
// access token on this one repository with "Contents: read and write" (to
// commit), "Pull requests: read and write" (to open the pull request) and
// "Actions: read and write" (to run the braindump sync).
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
    const response = await fetch(`${CONTENTS}${path}?ref=${encodeURIComponent(branch)}`, { headers: headers(token), cache: "no-store" });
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

// The sha of a file on a branch, or null if there is no such file. Needed to
// replace a file (see saveFile). The file's bytes come along, which is fine
// for the small images this is used for.
async function fileSha(token: string, path: string, branch: string): Promise<string | null> {
    const response = await fetch(`${CONTENTS}${path}?ref=${encodeURIComponent(branch)}`, { headers: headers(token), cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) return fail(response);
    return (await response.json()).sha ?? null;
}

// Writes a binary file (its bytes as base64, like an image) as one commit on
// the branch, replacing it if it is already there.
export async function saveBinaryFile(token: string, path: string, base64: string, message: string, branch: string): Promise<void> {
    const sha = await fileSha(token, path, branch);
    const body: Record<string, string> = { message, content: base64, branch };
    if (sha) body.sha = sha;
    await call(token, `contents/${path}`, { method: "PUT", body: JSON.stringify(body) });
}

// The commit a branch is at right now, or null if there is no such branch.
export async function branchTip(token: string, branch: string): Promise<string | null> {
    try {
        const ref = await call(token, `git/ref/heads/${branch}`);
        return ref.object.sha;
    } catch (e) {
        if (e instanceof GitHubError && e.status === 404) return null;
        throw e;
    }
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

// Deletes a branch. Fine if it is already gone.
export async function deleteBranch(token: string, name: string): Promise<void> {
    try {
        await call(token, `git/refs/heads/${name}`, { method: "DELETE" });
    } catch (e) {
        if (e instanceof GitHubError && (e.status === 404 || e.status === 422)) return;
        throw e;
    }
}

// Puts everything committed on `head` onto the live branch. When the live
// branch has not moved since `head` was made this just moves it forward, so
// master gets exactly the commits on `head`; otherwise GitHub makes a merge
// commit. Throws a 409 GitHubError if the two changed the same lines.
export async function publishBranch(token: string, head: string, message: string): Promise<void> {
    const sha = await branchTip(token, head);
    if (!sha) throw new GitHubError(404, `There is no ${head} branch.`);
    try {
        await call(token, `git/refs/heads/${REPO.branch}`, { method: "PATCH", body: JSON.stringify({ sha }) });
        return;
    } catch (e) {
        if (!(e instanceof GitHubError && e.status === 422)) throw e; // not a fast-forward
    }
    await call(token, "merges", { method: "POST", body: JSON.stringify({ base: REPO.branch, head, commit_message: message }) });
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

// ---- Workflows (GitHub Actions) ----

/** One run of a workflow, as the admin page follows it. */
export type WorkflowRun = {
    id: number;
    /** "queued" or "in_progress" while it runs, then "completed". */
    status: string;
    /** Once completed: "success", "failure", "cancelled"... */
    conclusion: string | null;
    /** The run's page on GitHub, with its log. */
    url: string;
    startedAt: Date;
};

const toRun = (run: { id: number; status: string; conclusion: string | null; html_url: string; created_at: string }): WorkflowRun => ({
    id: run.id,
    status: run.status,
    conclusion: run.conclusion,
    url: run.html_url,
    startedAt: new Date(run.created_at),
});

// The branch whose copy of a workflow is run: the one this build of the site
// came from (see next.config.ts), so a pull request's preview runs the pull
// request's version; the live site runs master's.
const WORKFLOW_BRANCH = process.env.BUILT_FROM_BRANCH || REPO.branch;

// Starts a workflow (its file name under .github/workflows). GitHub only
// acknowledges; the run itself shows up in latestRun a moment later.
export async function runWorkflow(token: string, file: string): Promise<void> {
    const response = await fetch(`${API}actions/workflows/${file}/dispatches`, {
        method: "POST",
        headers: headers(token),
        body: JSON.stringify({ ref: WORKFLOW_BRANCH }),
    });
    if (!response.ok) return fail(response);
}

// The most recent run of a workflow, or null if it has never run.
export async function latestRun(token: string, file: string): Promise<WorkflowRun | null> {
    const response = await fetch(`${API}actions/workflows/${file}/runs?per_page=1`, { headers: headers(token), cache: "no-store" });
    if (!response.ok) return fail(response);
    const run = (await response.json()).workflow_runs?.[0];
    return run ? toRun(run) : null;
}

// One run, by id, to see how far it has got.
export async function fetchRun(token: string, id: number): Promise<WorkflowRun> {
    const response = await fetch(`${API}actions/runs/${id}`, { headers: headers(token), cache: "no-store" });
    if (!response.ok) return fail(response);
    return toRun(await response.json());
}

// ---- Looking around the repository ----

// The names of the files in a folder of the repository, on a branch (the live
// one unless told otherwise); an empty list if the folder does not exist (yet).
export async function listFolder(token: string, path: string, branch: string = REPO.branch): Promise<string[]> {
    const response = await fetch(`${CONTENTS}${path}?ref=${encodeURIComponent(branch)}`, { headers: headers(token), cache: "no-store" });
    if (response.status === 404) return [];
    if (!response.ok) return fail(response);
    const items: { name: string; type: string }[] = await response.json();
    return items.filter((item) => item.type === "file").map((item) => item.name);
}

// When something under a path was last committed on a branch; null if never.
export async function lastCommitDate(token: string, path: string, branch: string = REPO.branch): Promise<Date | null> {
    const query = new URLSearchParams({ path, sha: branch, per_page: "1" });
    const response = await fetch(`${API}commits?${query}`, { headers: headers(token), cache: "no-store" });
    if (!response.ok) return fail(response);
    const commit = (await response.json())[0];
    const date = commit?.commit?.committer?.date ?? commit?.commit?.author?.date;
    return date ? new Date(date) : null;
}
