"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GitHubError, REPO, fetchRun, lastCommitDate, latestRun, listFolder, runWorkflow } from "@/lib/github";
import styles from "./SiteAdmin.module.css";

// The workflow that copies the vault's Braindump/ notes into the repository.
const WORKFLOW = "sync-braindump.yml";
const NOTES_PATH = "content/braindump";
// How often GitHub is asked how the run is going, and when to stop asking.
const POLL_MS = 4000;
const GIVE_UP_MS = 10 * 60 * 1000;

type State =
    | { kind: "idle" }
    | { kind: "starting" }
    | { kind: "running"; url: string }
    | { kind: "done"; url: string }
    | { kind: "error"; message: string };

type Notes = { count: number; synced: Date | null };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The braindump page is filled from the Obsidian vault, not typed in here. This
// is the "update" button: it runs the sync-braindump workflow on GitHub
// (.github/workflows/sync-braindump.yml), which copies the vault's Braindump/
// notes into the repository, commits them to master and rebuilds the site.
// Nothing reaches the site until the button is pressed, however often the
// vault itself is committed. The line next to it says what is on the site now
// and follows the run while it goes.
export default function BraindumpSync({ token }: { token: string }) {
    const [notes, setNotes] = useState<Notes | null>(null);
    const [state, setState] = useState<State>({ kind: "idle" });
    const alive = useRef(true);

    const look = useCallback(async () => {
        try {
            const [files, synced] = await Promise.all([listFolder(token, NOTES_PATH), lastCommitDate(token, NOTES_PATH)]);
            if (alive.current) setNotes({ count: files.filter((f) => f.endsWith(".md")).length, synced });
        } catch {
            /* the count is only a nicety; the button still works without it */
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
            if (alive.current) setState({ kind: "done", url: run.url });
        } catch (e) {
            if (alive.current) setState({ kind: "error", message: describe(e) });
        }
    }

    const busy = state.kind === "starting" || state.kind === "running";
    return (
        <div className={styles.row}>
            <button type="button" className={styles.button} disabled={busy} onClick={() => void update()}>
                update
            </button>
            <span className={styles.status} aria-live="polite" data-kind={state.kind}>
                <Line state={state} notes={notes} />
            </span>
        </div>
    );
}

function Line({ state, notes }: { state: State; notes: Notes | null }) {
    const onSite = notes && (
        <>
            {notes.count === 1 ? "1 note" : `${notes.count} notes`} on the site
            {notes.synced && <>, last updated {notes.synced.toLocaleDateString(undefined, { day: "numeric", month: "long" })}</>}
        </>
    );
    switch (state.kind) {
        case "idle":
            return <>{onSite ?? "the notes come from the Braindump folder of the vault"}. update copies the vault&apos;s notes to the site.</>;
        case "starting":
            return <>asking GitHub to sync…</>;
        case "running":
            return (
                <>
                    syncing the vault (
                    <a href={state.url} target="_blank" rel="noreferrer">
                        watch
                    </a>
                    )…
                </>
            );
        case "done":
            return (
                <>
                    synced: {onSite}. the site is rebuilding (
                    <a href={state.url} target="_blank" rel="noreferrer">
                        run
                    </a>
                    ).
                </>
            );
        case "error":
            return <>{state.message}</>;
    }
}

function describe(e: unknown) {
    if (e instanceof GitHubError) {
        if (e.status === 401) return "GitHub did not accept the token. Forget it and paste a new one.";
        if (e.status === 403) return "The token is not allowed to run workflows here (needs Actions: read and write).";
        if (e.status === 404) return `The sync workflow is not on ${REPO.branch} yet.`;
        return `GitHub said: ${e.message} (${e.status})`;
    }
    return e instanceof Error ? e.message : "Something went wrong.";
}
