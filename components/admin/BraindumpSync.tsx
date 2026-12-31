"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GitHubError, REPO, branchTip, deleteBranch, fetchRun, lastCommitDate, latestRun, listFolder, publishBranch, runWorkflow } from "@/lib/github";
import styles from "./SiteAdmin.module.css";
import { NOTES_PATH, PREVIEW_BRANCH } from "./stagedNotes";

// The workflow that copies the vault's Braindump/ notes onto the preview branch.
const WORKFLOW = "sync-braindump.yml";
// Vercel builds that branch too, at an address made from the project, the
// branch (with / as -) and the team: the full build of the staged notes, text
// and images and all. Opening it asks for a Vercel login the first time, since
// previews are not public. The quick look is the admin's own preview button.
const PREVIEW_URL = "https://portfolio-git-braindump-preview-ej1ngs-projects.vercel.app";
// How often GitHub is asked how the run is going, and when to stop asking.
const POLL_MS = 4000;
const GIVE_UP_MS = 10 * 60 * 1000;

type State =
    | { kind: "idle" }
    | { kind: "starting" }
    | { kind: "running"; url: string }
    | { kind: "synced"; url: string }
    | { kind: "publishing" }
    | { kind: "published" }
    | { kind: "discarding" }
    | { kind: "discarded" }
    | { kind: "error"; message: string };

type Folder = { count: number; date: Date | null };
// What is on the site, and what is waiting on the preview branch (null if nothing).
type Notes = { live: Folder; staged: Folder | null };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The braindump page is filled from the Obsidian vault, not typed in here.
// Two buttons stand in for it:
//
//   update  runs the sync-braindump workflow on GitHub
//           (.github/workflows/sync-braindump.yml), which copies the vault's
//           Braindump/ notes onto the preview branch (or stops at once if the
//           site or the preview already has them); Vercel builds that branch
//           too. The site itself does not change. The admin's preview button
//           then lists the staged notes (stagedNotes.ts).
//   commit  moves the preview branch onto master; Vercel rebuilds the site
//           and the notes are live.
//
// So nothing reaches the site until commit is pressed, however often the vault
// itself is committed, and update can be pressed again any time to refresh the
// preview. The line next to the buttons says what is live, what is staged,
// and follows the sync while it runs.
export default function BraindumpSync({ token }: { token: string }) {
    const [notes, setNotes] = useState<Notes | null>(null);
    const [state, setState] = useState<State>({ kind: "idle" });
    const alive = useRef(true);

    const look = useCallback(async () => {
        try {
            const folder = async (branch: string): Promise<Folder> => {
                const [files, date] = await Promise.all([listFolder(token, NOTES_PATH, branch), lastCommitDate(token, NOTES_PATH, branch)]);
                return { count: files.filter((f) => f.endsWith(".md")).length, date };
            };
            const [live, previewTip] = await Promise.all([folder(REPO.branch), branchTip(token, PREVIEW_BRANCH)]);
            const staged = previewTip ? await folder(PREVIEW_BRANCH) : null;
            if (alive.current) setNotes({ live, staged });
        } catch {
            /* the counts are only a nicety; the buttons still work without them */
        }
    }, [token]);

    useEffect(() => {
        alive.current = true;
        void look();
        return () => {
            alive.current = false;
        };
    }, [look]);

    async function update() {
        setState({ kind: "starting" });
        const asked = Date.now();
        try {
            await runWorkflow(token, WORKFLOW);
            // GitHub only acknowledges the request; find the run it made.
            let run = null;
            while (!run && Date.now() - asked < 60_000) {
                await sleep(POLL_MS);
                const latest = await latestRun(token, WORKFLOW);
                // A run that began shortly before the request is ours too (clocks differ a little).
                if (latest && latest.startedAt.getTime() >= asked - 60_000) run = latest;
            }
            if (!run) throw new Error("GitHub did not start the sync. Try again in a moment.");
            if (!alive.current) return;
            setState({ kind: "running", url: run.url });
            while (run.status !== "completed" && Date.now() - asked < GIVE_UP_MS) {
                await sleep(POLL_MS);
                run = await fetchRun(token, run.id);
            }
            if (!alive.current) return;
            if (run.conclusion !== "success") {
                throw new Error(`The sync ${run.conclusion === "failure" ? "failed" : (run.conclusion ?? "did not finish")}. See its log on GitHub.`);
            }
            await look();
            if (alive.current) setState({ kind: "synced", url: run.url });
        } catch (e) {
            if (alive.current) setState({ kind: "error", message: describe(e) });
        }
    }

    async function commit() {
        setState({ kind: "publishing" });
        try {
            await publishBranch(token, PREVIEW_BRANCH, "Publish the braindump notes from the vault");
            await deleteBranch(token, PREVIEW_BRANCH);
            await look();
            if (alive.current) setState({ kind: "published" });
        } catch (e) {
            if (alive.current) setState({ kind: "error", message: describe(e) });
        }
    }

    async function discard() {
        if (!window.confirm("Throw away the preview? The vault itself is untouched; update makes it again.")) return;
        setState({ kind: "discarding" });
        try {
            await deleteBranch(token, PREVIEW_BRANCH);
            await look();
            if (alive.current) setState({ kind: "discarded" });
        } catch (e) {
            if (alive.current) setState({ kind: "error", message: describe(e) });
        }
    }

    const busy = state.kind === "starting" || state.kind === "running" || state.kind === "publishing" || state.kind === "discarding";
    return (
        <div className={styles.row}>
            <button type="button" className={styles.button} disabled={busy} onClick={() => void update()}>
                update
            </button>
            {notes?.staged && (
                <button type="button" className={styles.button} disabled={busy} onClick={() => void commit()}>
                    commit
                </button>
            )}
            <span className={styles.status} aria-live="polite" data-kind={state.kind}>
                <Line state={state} notes={notes} busy={busy} onDiscard={() => void discard()} />
            </span>
        </div>
    );
}

function Line({ state, notes, busy, onDiscard }: { state: State; notes: Notes | null; busy: boolean; onDiscard: () => void }) {
    const count = (n: number) => (n === 1 ? "1 note" : `${n} notes`);
    const day = (date: Date) => date.toLocaleDateString(undefined, { day: "numeric", month: "long" });
    const live = notes && (
        <>
            {count(notes.live.count)} on the site{notes.live.date && <>, last updated {day(notes.live.date)}</>}
        </>
    );
    const staged = notes?.staged && (
        <>
            {count(notes.staged.count)} staged from the vault{notes.staged.date && <> on {day(notes.staged.date)}</>} (
            <a href={PREVIEW_URL} target="_blank" rel="noreferrer">
                full build
            </a>
            {" · "}
            <button type="button" className={styles.link} disabled={busy} onClick={onDiscard}>
                discard
            </button>
            ). preview shows them; commit puts them on the site.
        </>
    );
    switch (state.kind) {
        case "idle":
            return staged ? (
                <>
                    {live}. {staged}
                </>
            ) : (
                <>{live ?? "the notes come from the Braindump folder of the vault"}. update looks in the vault for new notes.</>
            );
        case "starting":
            return <>asking GitHub to sync…</>;
        case "running":
            return (
                <>
                    checking the vault (
                    <a href={state.url} target="_blank" rel="noreferrer">
                        watch
                    </a>
                    )…
                </>
            );
        case "synced":
            return staged ? <>{staged}</> : <>already up to date: the site has the vault&apos;s notes.</>;
        case "publishing":
            return <>putting the notes on the site…</>;
        case "published":
            return <>committed: {live}. the site is rebuilding.</>;
        case "discarding":
            return <>throwing the preview away…</>;
        case "discarded":
            return <>preview discarded. {live}.</>;
        case "error":
            return <>{state.message}</>;
    }
}

function describe(e: unknown) {
    if (e instanceof GitHubError) {
        if (e.status === 401) return "GitHub did not accept the token. Forget it and paste a new one.";
        if (e.status === 403) return "The token is not allowed to do that here (needs Contents and Actions, both read and write).";
        if (e.status === 404) return `The sync workflow is not on ${REPO.branch} yet.`;
        if (e.status === 409) return "The site changed its notes since the preview was made. Press update to make the preview again, then commit.";
        return `GitHub said: ${e.message} (${e.status})`;
    }
    return e instanceof Error ? e.message : "Something went wrong.";
}
