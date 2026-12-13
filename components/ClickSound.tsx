"use client";

import { useEffect } from "react";
import { playClick, prepareClick, wakeClick } from "@/lib/clickSound";

// Plays the click sound for every click anywhere on the site. It draws nothing;
// it is placed once in app/layout.tsx. The sound itself is in lib/clickSound.ts.
export default function ClickSound() {
    useEffect(() => {
        // Load the sound as soon as the page opens, and switch the audio engine on
        // at the first press, so there is nothing left to wait for at click time.
        prepareClick();
        const onPress = () => wakeClick();
        // Mouse: play when the button is released (also at the end of a drag).
        const onPointerUp = (e: PointerEvent) => {
            if (e.pointerType === "mouse" && e.button === 0) playClick();
        };
        // Touch and keyboard: play on a finished tap / Enter press instead, so
        // scrolling with a finger stays silent.
        const onClick = (e: MouseEvent) => {
            if ((e as PointerEvent).pointerType !== "mouse") playClick();
        };
        // "true" = hear the event before anything on the page can swallow it.
        document.addEventListener("pointerdown", onPress, true);
        document.addEventListener("keydown", onPress, true);
        document.addEventListener("pointerup", onPointerUp, true);
        document.addEventListener("click", onClick, true);
        return () => {
            document.removeEventListener("pointerdown", onPress, true);
            document.removeEventListener("keydown", onPress, true);
            document.removeEventListener("pointerup", onPointerUp, true);
            document.removeEventListener("click", onClick, true);
        };
    }, []);

    return null;
}
