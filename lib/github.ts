// The GitHub REST API from the browser: reading and writing one file of the
// repository (the admin page, components/admin/SiteAdmin.tsx, commits
// content/site.json with it) and running a workflow (the braindump "update"
// button, components/admin/BraindumpSync.tsx).

// Where the site lives on GitHub. Commits go to this branch, and every push to
// it rebuilds the site (.github/workflows/deploy.yml).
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
// commit) and "Actions: read and write" (to run the braindump sync).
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
    const response = await fetch(`${CONTENTS}${path}?ref=${REPO.branch}`, { headers: headers(token), cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) return fail(response);
    const file = await response.json();
    return { text: decode(file.content), sha: file.sha };
}

// Writes the whole file as one commit on the branch. Returns the new sha.
export async function saveFile(token: string, path: string, text: string, sha: string | null, message: string): Promise<string> {
    const body: Record<string, string> = { message, content: encode(text), branch: REPO.branch };
    if (sha) body.sha = sha;
    const response = await fetch(`${CONTENTS}${path}`, { method: "PUT", headers: headers(token), body: JSON.stringify(body) });
    if (!response.ok) return fail(response);
    return (await response.json()).content.sha;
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

// Starts a workflow (its file name under .github/workflows) on the branch.
// GitHub only acknowledges; the run itself shows up in latestRun a moment later.
export async function runWorkflow(token: string, file: string): Promise<void> {
    const response = await fetch(`${API}actions/workflows/${file}/dispatches`, {
        method: "POST",
        headers: headers(token),
        body: JSON.stringify({ ref: REPO.branch }),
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

// The names of the files in a folder of the repository; an empty list if the
// folder does not exist (yet).
export async function listFolder(token: string, path: string): Promise<string[]> {
    const response = await fetch(`${CONTENTS}${path}?ref=${REPO.branch}`, { headers: headers(token), cache: "no-store" });
    if (response.status === 404) return [];
    if (!response.ok) return fail(response);
    const items: { name: string; type: string }[] = await response.json();
    return items.filter((item) => item.type === "file").map((item) => item.name);
}

// When something under a path was last committed on the branch; null if never.
export async function lastCommitDate(token: string, path: string): Promise<Date | null> {
    const query = new URLSearchParams({ path, sha: REPO.branch, per_page: "1" });
    const response = await fetch(`${API}commits?${query}`, { headers: headers(token), cache: "no-store" });
    if (!response.ok) return fail(response);
    const commit = (await response.json())[0];
    const date = commit?.commit?.committer?.date ?? commit?.commit?.author?.date;
    return date ? new Date(date) : null;
}
