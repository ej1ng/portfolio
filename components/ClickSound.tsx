"use client";

import { useEffect } from "react";
import { playClick } from "@/lib/clickSound";

// Plays the click sound for every click anywhere on the site. It draws nothing;
// it is placed once in app/layout.tsx. The sound itself is in lib/clickSound.ts.
export default function ClickSound() {
    useEffect(() => {
        // Mouse: play the moment the button goes down, so it feels instant.
        const onPointerDown = (e: PointerEvent) => {
            if (e.pointerType === "mouse" && e.button === 0) playClick();
        };
        // Touch and keyboard: play on a finished tap / Enter press instead, so
        // scrolling with a finger stays silent.
        const onClick = (e: MouseEvent) => {
            if ((e as PointerEvent).pointerType !== "mouse") playClick();
        };
        // "true" = hear the event before anything on the page can swallow it.
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("click", onClick, true);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown, true);
            document.removeEventListener("click", onClick, true);
        };
    }, []);

    return null;
}
