"use client";

import { useEffect, useRef, useState } from "react";
import { currentTheme, otherTheme, type Theme } from "@/lib/theme";
import styles from "./ThemeWindow.module.css";

// A grey box that is being moved, resized or rotated says where it is with
// this event: its four corners on screen, in order round the box, or null
// when it is let go.
export const WINDOW_EVENT = "placeholderbox:window";
export type Corner = { x: number; y: number };
export type WindowDetail = { corners: Corner[] } | null;

// The window a grey box opens while it is being dragged: a second copy of the
// page (the nav and the page's content, no boxes) in the other theme, laid
// over the real one in exact register and cut to the box's outline, so the
// box shows the page as it looks at night by day, and by day at night.
// Rendered by Shell.tsx; it does nothing until a box sends WINDOW_EVENT.
// The copy is only to look at: it cannot be clicked, focused or read aloud.
export default function ThemeWindow({ children }: { children: React.ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const [view, setView] = useState<{ theme: Theme; clip: string } | null>(null);

    useEffect(() => {
        const onWindow = (e: Event) => {
            const detail = (e as CustomEvent<WindowDetail>).detail;
            const el = ref.current;
            if (!detail || !el) {
                setView(null);
                return;
            }
            // The clip is measured from this element's own top left corner.
            const rect = el.getBoundingClientRect();
            const points = detail.corners.map((c) => `${c.x - rect.left}px ${c.y - rect.top}px`).join(", ");
            setView({ theme: otherTheme(currentTheme()), clip: `polygon(${points})` });
        };
        window.addEventListener(WINDOW_EVENT, onWindow);
        return () => window.removeEventListener(WINDOW_EVENT, onWindow);
    }, []);

    return (
        <div
            ref={ref}
            className={styles.window}
            data-theme={view?.theme}
            data-open={view ? "" : undefined}
            style={view ? { clipPath: view.clip } : undefined}
            aria-hidden="true"
            inert
        >
            {children}
        </div>
    );
}
