"use client";

import { useEffect, useId, useRef, useState } from "react";
import { THEME_EVENT, currentTheme, otherTheme, type Theme } from "@/lib/theme";
import styles from "./ThemeWindow.module.css";

// Every grey box says where it is with this event: its four corners on screen,
// in order round the box, while the mouse is over it, it is selected or it is
// being dragged,
// and null once it is neither (or it leaves the page).
export const WINDOW_EVENT = "placeholderbox:window";
// Sent by the window once it is listening, so boxes already on the page send
// their corners again.
export const RESEND_EVENT = "placeholderbox:resend";
export type Corner = { x: number; y: number };
export type WindowDetail = { id: string; corners: Corner[] | null };

// The other theme, seen through a grey box while the mouse is over it, it is
// selected or it is being dragged. This is a second copy of the page (the nav and the page's
// content, no boxes) in the other theme, laid over the real one in exact
// register and cut to the open boxes' outlines, so a box shows the page as it
// looks at night by day, and by day at night (PlaceholderBox.tsx). Rendered
// by Shell.tsx. The copy is only to look at: it cannot be clicked, focused or
// read aloud.
export default function ThemeWindow({ children }: { children: React.ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const clipId = useId();
    const [theme, setTheme] = useState<Theme | null>(null);
    // Each box's corners, measured from this element's own top left corner.
    const [boxes, setBoxes] = useState<Map<string, Corner[]>>(new Map());

    useEffect(() => {
        const onWindow = (e: Event) => {
            const { id, corners } = (e as CustomEvent<WindowDetail>).detail;
            const rect = ref.current?.getBoundingClientRect();
            setBoxes((map) => {
                const next = new Map(map);
                if (corners && rect) next.set(id, corners.map((c) => ({ x: c.x - rect.left, y: c.y - rect.top })));
                else next.delete(id);
                return next;
            });
        };
        const onTheme = () => setTheme(otherTheme(currentTheme()));
        window.addEventListener(WINDOW_EVENT, onWindow);
        window.addEventListener(THEME_EVENT, onTheme);
        onTheme();
        window.dispatchEvent(new Event(RESEND_EVENT));
        return () => {
            window.removeEventListener(WINDOW_EVENT, onWindow);
            window.removeEventListener(THEME_EVENT, onTheme);
        };
    }, []);

    const open = boxes.size > 0 && theme !== null;
    return (
        <>
            {/* One clip made of every box's outline (a plain clip-path: polygon() can only hold one) */}
            <svg width="0" height="0" className={styles.clip} aria-hidden="true">
                <defs>
                    <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
                        {[...boxes].map(([id, corners]) => (
                            <polygon key={id} points={corners.map((c) => `${c.x},${c.y}`).join(" ")} />
                        ))}
                    </clipPath>
                </defs>
            </svg>
            <div
                ref={ref}
                className={styles.window}
                data-theme={theme ?? undefined}
                data-open={open ? "" : undefined}
                style={{ clipPath: `url(#${clipId})` }}
                aria-hidden="true"
                inert
            >
                {children}
            </div>
        </>
    );
}
