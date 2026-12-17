"use client";

import { useEffect } from "react";
import { playSound, prepareSounds, wakeSounds } from "@/lib/sounds";

// Things that do something when pressed: links, buttons, tabs, the star tiles.
// Pressing one of these plays the "select" sound instead of the plain click.
const PRESSABLE = "a, button, [role='button'], [role='radio'], summary";
// Things that make the hover sound when the mouse arrives on them: only the
// letters of the name and the nav links at the top left. They are marked with
// data-hover-sound (components/Wordmark.tsx, components/nav/SiteNav.tsx).
// Nothing else on the page sounds on hover.
const HIGHLIGHTS = "[data-hover-sound]";

// A switched-off button neither lights up nor does anything, so it is treated as plain page.
const live = (target: Element | null) => target && !target.matches(":disabled, [aria-disabled='true']");
const pressedThing = (e: Event) => (e.target as Element | null)?.closest?.(PRESSABLE) ?? null;

// Plays the site's sounds. It draws nothing; it is placed once in app/layout.tsx.
// The sounds themselves are in lib/sounds.ts.
//  - "select" for a press on a link, button, tab or star; "click" for a press
//    anywhere else on the page
//  - "hover" each time the mouse moves onto a letter of the name or a nav link
export default function Sounds() {
    useEffect(() => {
        // Load the sounds as soon as the page opens, and switch the audio engine on
        // at the first press, so there is nothing left to wait for at click time.
        prepareSounds();
        const onPress = () => wakeSounds();
        const press = (e: Event) => playSound(live(pressedThing(e)) ? "select" : "click");
        // Mouse: play when the button is released (also at the end of a drag).
        const onPointerUp = (e: PointerEvent) => {
            if (e.pointerType === "mouse" && e.button === 0) press(e);
        };
        // Touch and keyboard: play on a finished tap / Enter press instead, so
        // scrolling with a finger stays silent.
        const onClick = (e: MouseEvent) => {
            if ((e as PointerEvent).pointerType !== "mouse") press(e);
        };
        // Hover: once each time the mouse enters a marked thing (not again while
        // it moves around inside it). Fingers do not hover, so touch is silent.
        let hovered: Element | null = null;
        const onPointerOver = (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            const target = (e.target as Element | null)?.closest?.(HIGHLIGHTS) ?? null;
            if (target === hovered) return;
            hovered = target;
            if (live(target)) playSound("hover");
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
