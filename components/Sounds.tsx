"use client";

import { useEffect } from "react";
import { playSound, prepareSounds, wakeSounds } from "@/lib/sounds";

// Things that light up when the mouse arrives on them (the colour-flip block on
// the nav links, the toggle and the buttons, the outline on a book cover, a
// letter of the name). Plain text and the grey boxes are not in this list, so
// they stay quiet.
const HIGHLIGHTS = "a, button, [role='button'], [role='radio'], summary, .wordmark-hit";

// Plays the site's sounds: the click for every click anywhere, and the hover
// tick each time the mouse moves onto something that highlights. It draws
// nothing; it is placed once in app/layout.tsx. The sounds themselves are in
// lib/sounds.ts.
export default function Sounds() {
    useEffect(() => {
        // Load the sounds as soon as the page opens, and switch the audio engine on
        // at the first press, so there is nothing left to wait for at click time.
        prepareSounds();
        const onPress = () => wakeSounds();
        // Mouse: play when the button is released (also at the end of a drag).
        const onPointerUp = (e: PointerEvent) => {
            if (e.pointerType === "mouse" && e.button === 0) playSound("click");
        };
        // Touch and keyboard: play on a finished tap / Enter press instead, so
        // scrolling with a finger stays silent.
        const onClick = (e: MouseEvent) => {
            if ((e as PointerEvent).pointerType !== "mouse") playSound("click");
        };
        // Hover: once each time the mouse enters a highlighted thing (not again
        // while it moves around inside it). Fingers do not hover, so touch is silent.
        let hovered: Element | null = null;
        const onPointerOver = (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            const target = (e.target as Element | null)?.closest?.(HIGHLIGHTS) ?? null;
            if (target === hovered) return;
            hovered = target;
            // A switched-off button does not light up, so it makes no sound either.
            if (target && !target.matches(":disabled, [aria-disabled='true']")) playSound("hover");
        };
        // "true" = hear the event before anything on the page can swallow it.
        document.addEventListener("pointerdown", onPress, true);
        document.addEventListener("keydown", onPress, true);
        document.addEventListener("pointerup", onPointerUp, true);
        document.addEventListener("click", onClick, true);
        document.addEventListener("pointerover", onPointerOver, true);
        return () => {
            document.removeEventListener("pointerdown", onPress, true);
            document.removeEventListener("keydown", onPress, true);
            document.removeEventListener("pointerup", onPointerUp, true);
            document.removeEventListener("click", onClick, true);
            document.removeEventListener("pointerover", onPointerOver, true);
        };
    }, []);

    return null;
}
