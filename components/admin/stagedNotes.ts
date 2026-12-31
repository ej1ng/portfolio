import type { NoteSummary } from "@/components/braindump/BraindumpList";
import { branchTip, fetchFile, listFolder } from "@/lib/github";

// Where the braindump "update" button puts the vault's notes: one commit on
// top of master, waiting to be committed (.github/workflows/sync-braindump.yml).
export const PREVIEW_BRANCH = "braindump/preview";
// The notes themselves, on any branch.
export const NOTES_PATH = "content/braindump";

// The notes staged on the preview branch, as the braindump list shows them, or
// null if nothing is staged. Read straight from GitHub (one request per note),
// so the admin's preview can list notes the site has not been built with yet.
export async function loadStagedNotes(token: string): Promise<NoteSummary[] | null> {
    if (!(await branchTip(token, PREVIEW_BRANCH))) return null;
    const files = (await listFolder(token, NOTES_PATH, PREVIEW_BRANCH)).filter((f) => f.endsWith(".md"));
    const notes = await Promise.all(
        files.map(async (file): Promise<NoteSummary> => {
            const id = file.slice(0, -".md".length);
            const got = await fetchFile(token, `${NOTES_PATH}/${file}`, PREVIEW_BRANCH);
            const data = frontmatter(got?.text ?? "");
            return { id, title: data.title || id, date: data.date ?? "", ...(data.summary ? { summary: data.summary } : {}) };
        })
    );
    // Newest first, as on the site.
    return notes.sort((a, b) => b.date.localeCompare(a.date));
}

// The `key: value` lines between the --- fences at the top of a note. The sync
// script writes them one per line with plain or quoted values, which is all
// this reads; it is not a YAML parser.
function frontmatter(text: string): Record<string, string> {
    const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    const out: Record<string, string> = {};
    if (!block) return out;
    for (const line of block[1].split(/\r?\n/)) {
        const pair = /^(\w+):\s*(.*)$/.exec(line);
        if (!pair) continue;
        let value = pair[2].trim();
        if (value.length >= 2 && ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"')))) {
            value = value.slice(1, -1);
        }
        out[pair[1]] = value;
    }
    return out;
}
