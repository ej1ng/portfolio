"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { WINDOW_EVENT, type Corner, type WindowDetail } from "@/components/ThemeWindow";
import { toggleTheme } from "@/lib/theme";
import styles from "./PlaceholderBox.module.css";

type Props = {
    /** Width / height of the box, e.g. "16 / 9". */
    aspectRatio?: string;
    /** Starting position and width come from the page layout. */
    className?: string;
};

// Shortest side a box can be shrunk to, in pixels.
const MIN_SIZE = 40;
// Widest a box can get, relative to the longer side of the screen: enough to
// cover the whole screen at any angle, which switches the theme (see below).
const MAX_SCREENS = 2;
// Holding Shift while rotating snaps to steps of this many degrees.
const ROTATE_SNAP = 15;
// Below this screen width the boxes are stacked full-width, so they stay put.
const PHONE_WIDTH = 600;

// The eight resize handles: which way each one pulls (x: -1 left, 1 right; y: -1 up, 1 down).
const HANDLES = [
    { name: "nw", hx: -1, hy: -1 },
    { name: "n", hx: 0, hy: -1 },
    { name: "ne", hx: 1, hy: -1 },
    { name: "e", hx: 1, hy: 0 },
    { name: "se", hx: 1, hy: 1 },
    { name: "s", hx: 0, hy: 1 },
    { name: "sw", hx: -1, hy: 1 },
    { name: "w", hx: -1, hy: 0 },
] as const;

// Where the box is and how big. x / y are pixels away from its starting spot;
// w / h are measured in "starting widths" (w = 1 is the original width), so the
// box still scales with the window.
type Shape = { x: number; y: number; w: number; h: number; rotation: number };

// Whichever box was touched last sits on top of the other boxes. Each box
// announces itself with this event and the others step back. (All boxes stay
// behind the page's text and nav, which sit on a higher layer.)
const TOP_EVENT = "placeholderbox:top";
// Put on <html> while a box is being moved, resized or rotated.
const DRAGGING_CLASS = "box-gesture";

type Gesture = "move" | "resize" | "rotate";

// The four corners of a box on screen, in order round the box, from where it
// sits (its slot), its shape and its angle (it turns about its centre).
function cornersOf(slot: DOMRect, shape: Shape): Corner[] {
    const w = shape.w * slot.width;
    const h = shape.h * slot.width;
    const cx = slot.left + shape.x + w / 2;
    const cy = slot.top + shape.y + h / 2;
    const a = (shape.rotation * Math.PI) / 180;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    return [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ].map(([sx, sy]) => ({
        x: cx + (sx * w * cos) / 2 - (sy * h * sin) / 2,
        y: cy + (sx * w * sin) / 2 + (sy * h * cos) / 2,
    }));
}

// Whether a point is inside the box (a convex shape with its corners in order).
function inside(point: Corner, corners: Corner[]) {
    let sign = 0;
    for (let i = 0; i < corners.length; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % corners.length];
        const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
        if (cross === 0) continue;
        if (sign === 0) sign = Math.sign(cross);
        else if (Math.sign(cross) !== sign) return false;
    }
    return true;
}

// Whether the box covers every corner of the screen, and so the whole of it.
function coversScreen(corners: Corner[]) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    return [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
    ].every((point) => inside(point, corners));
}

function parseRatio(value: string) {
    const [a, b] = value.split("/").map((part) => parseFloat(part));
    return a > 0 && b > 0 ? a / b : 16 / 9;
}

// A plain grey box that holds a spot on the page until real content (an image,
// a project preview...) is ready. It works like an object in a design tool:
// hovering shows its outline and the eight resize handles, so it is clear it
// can be picked up. Drag it to move it, drag one of the eight handles to resize
// it (it always keeps its shape), and, once it is clicked, drag the round
// handle that appears above it to rotate (hold Shift to snap). Double-click
// puts it back.
// A box that was touched stays "selected" (handles showing) until a click
// elsewhere or Escape, so the handles do not vanish mid-drag or on touch
// screens, which have no hover. The box is decorative, so screen readers skip it.
//
// While it is being moved, resized or rotated the box is a window into the
// other theme: it tells the theme window (components/ThemeWindow.tsx) where
// its corners are, and the page shows through it as it looks at night (by
// day) or by day (at night). Stretch it until it covers the whole screen and
// the site switches to that theme for good: the box already showed it over
// everything, so nothing visibly changes but the box, which goes back to its
// starting spot.
//
// The outer "slot" keeps the box's original place in the layout, so moving or
// resizing the box never pushes the rest of the page around.
export default function PlaceholderBox({ aspectRatio = "16 / 9", className = "" }: Props) {
    const ratio = parseRatio(aspectRatio);
    const home: Shape = { x: 0, y: 0, w: 1, h: 1 / ratio, rotation: 0 };

    const slotRef = useRef<HTMLDivElement>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    // Stops the gesture in progress (set while the mouse / finger is down).
    const stopGesture = useRef<(() => void) | null>(null);

    const [shape, setShape] = useState<Shape>(home);
    const [selected, setSelected] = useState(false);
    const [onTop, setOnTop] = useState(false);
    const [gesture, setGesture] = useState<Gesture | null>(null);

    // While a gesture is on, tell the theme window where the box is after
    // every change; and if the box has grown over the whole screen, switch the
    // theme and put the box back. Once the gesture ends, close the window.
    useEffect(() => {
        const send = (detail: WindowDetail) => window.dispatchEvent(new CustomEvent<WindowDetail>(WINDOW_EVENT, { detail }));
        const slot = slotRef.current;
        if (!gesture || !slot) {
            send(null);
            return;
        }
        const corners = cornersOf(slot.getBoundingClientRect(), shape);
        if (coversScreen(corners)) {
            stopGesture.current?.();
            toggleTheme({ snap: true });
            setShape(home);
            setSelected(false);
            send(null);
            return;
        }
        send({ corners });
        // `home` is made afresh each render but never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gesture, shape]);

    useEffect(() => {
        const onOtherTop = (e: Event) => setOnTop((e as CustomEvent).detail === slotRef.current);
        window.addEventListener(TOP_EVENT, onOtherTop);
        return () => window.removeEventListener(TOP_EVENT, onOtherTop);
    }, []);
    const bringToTop = () => window.dispatchEvent(new CustomEvent(TOP_EVENT, { detail: slotRef.current }));

    // Deselect on a click anywhere outside this box, or on Escape.
    useEffect(() => {
        if (!selected) return;
        const onPointerDown = (e: PointerEvent) => {
            if (!slotRef.current?.contains(e.target as Node)) setSelected(false);
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setSelected(false);
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [selected]);

    // Clean up if the page is left mid-drag.
    useEffect(() => () => stopGesture.current?.(), []);

    // Shared start for move / resize / rotate: follows the pointer until it is released.
    function track(e: ReactPointerEvent, kind: Gesture, onMove: (ev: PointerEvent) => void) {
        e.preventDefault();
        e.stopPropagation();
        stopGesture.current?.();
        const stop = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", stop);
            window.removeEventListener("pointercancel", stop);
            stopGesture.current = null;
            document.documentElement.classList.remove(DRAGGING_CLASS);
            setGesture(null);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", stop);
        window.addEventListener("pointercancel", stop);
        stopGesture.current = stop;
        // Big plus cursor everywhere until the mouse is released (see app/globals.css).
        document.documentElement.classList.add(DRAGGING_CLASS);
        setGesture(kind);
    }

    // Measurements taken when a gesture begins.
    function measure() {
        const slot = slotRef.current;
        const box = boxRef.current;
        if (!slot || !box) return null;
        // The boxes may roam anywhere inside the layer that holds them (BoxLayer.tsx).
        const area = (slot.closest("[data-box-area]") ?? document.documentElement).getBoundingClientRect();
        return { slot: slot.getBoundingClientRect(), bounds: box.getBoundingClientRect(), area };
    }

    const canInteract = (e: ReactPointerEvent) => e.button === 0 && window.innerWidth > PHONE_WIDTH;

    function startMove(e: ReactPointerEvent) {
        if (!canInteract(e)) return;
        const m = measure();
        if (!m) return;
        setSelected(true);
        bringToTop();

        const start = shape;
        const startX = e.clientX;
        const startY = e.clientY;
        // Keep the whole box inside the page area. A box that has been stretched
        // bigger than the area cannot be inside it, so it moves freely that way.
        const minDx = m.bounds.width > m.area.width ? -Infinity : m.area.left - m.bounds.left;
        const maxDx = m.bounds.width > m.area.width ? Infinity : Math.max(m.area.right - m.bounds.right, minDx);
        const minDy = m.bounds.height > m.area.height ? -Infinity : m.area.top - m.bounds.top;
        const maxDy = m.bounds.height > m.area.height ? Infinity : Math.max(m.area.bottom - m.bounds.bottom, minDy);

        track(e, "move", (ev) => {
            const dx = Math.min(Math.max(ev.clientX - startX, minDx), maxDx);
            const dy = Math.min(Math.max(ev.clientY - startY, minDy), maxDy);
            setShape((s) => ({ ...s, x: start.x + dx, y: start.y + dy }));
        });
    }

    function startResize(e: ReactPointerEvent, hx: number, hy: number) {
        if (!canInteract(e)) return;
        const m = measure();
        if (!m) return;
        setSelected(true);
        bringToTop();

        const start = shape;
        const unit = m.slot.width; // pixels per "starting width"
        const w0 = start.w * unit;
        const h0 = start.h * unit;
        const angle = (start.rotation * Math.PI) / 180;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        // Centre of the box on screen.
        const cx = m.slot.left + start.x + w0 / 2;
        const cy = m.slot.top + start.y + h0 / 2;
        // The point that must not move while resizing (-1 = left / top, 1 = right / bottom):
        //  - corner handles: the opposite corner
        //  - left / right handles: the top corner on the far side
        //  - top / bottom handles: the left corner on the far side
        const ax = hx ? -hx : -1;
        const ay = hy ? -hy : -1;
        const anchorX = cx + (ax * w0 * cos) / 2 - (ay * h0 * sin) / 2;
        const anchorY = cy + (ax * w0 * sin) / 2 + (ay * h0 * cos) / 2;
        const startX = e.clientX;
        const startY = e.clientY;
        // The box always keeps its shape, so resizing is one number: how many
        // times bigger than at the start. These are its limits: no side shorter
        // than MIN_SIZE, and no wider than MAX_SCREENS screens, so it can always
        // be stretched over the whole screen (which switches the theme) but
        // not much further.
        const minScale = MIN_SIZE / Math.min(w0, h0);
        const maxScale = (MAX_SCREENS * Math.max(window.innerWidth, window.innerHeight)) / w0;

        track(e, "resize", (ev) => {
            // Pointer travel, turned to match the box's rotation.
            const rawX = ev.clientX - startX;
            const rawY = ev.clientY - startY;
            const dx = rawX * cos + rawY * sin;
            const dy = -rawX * sin + rawY * cos;

            const sw = (w0 + hx * dx) / w0;
            const sh = (h0 + hy * dy) / h0;
            // On a corner, follow whichever direction the pointer moved more.
            let scale = hx && hy ? (Math.abs(sw - 1) > Math.abs(sh - 1) ? sw : sh) : hx ? sw : sh;
            scale = Math.min(Math.max(scale, minScale), Math.max(maxScale, minScale));
            const w = w0 * scale;
            const h = h0 * scale;

            // New centre, placed so the anchor stays exactly where it was. The box
            // may grow past the edge of the page (what sticks out is cut off,
            // BoxLayer.module.css): that is how it gets to cover the screen.
            const ncx = anchorX - (ax * w * cos) / 2 + (ay * h * sin) / 2;
            const ncy = anchorY - (ax * w * sin) / 2 - (ay * h * cos) / 2;

            setShape((s) => ({
                ...s,
                w: w / unit,
                h: h / unit,
                x: ncx - w / 2 - m.slot.left,
                y: ncy - h / 2 - m.slot.top,
            }));
        });
    }

    function startRotate(e: ReactPointerEvent) {
        if (!canInteract(e)) return;
        const m = measure();
        if (!m) return;
        setSelected(true);
        bringToTop();

        const start = shape;
        const cx = m.bounds.left + m.bounds.width / 2;
        const cy = m.bounds.top + m.bounds.height / 2;
        const angleAt = (x: number, y: number) => (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
        const startAngle = angleAt(e.clientX, e.clientY);

        track(e, "rotate", (ev) => {
            let rotation = start.rotation + angleAt(ev.clientX, ev.clientY) - startAngle;
            if (ev.shiftKey) rotation = Math.round(rotation / ROTATE_SNAP) * ROTATE_SNAP;
            setShape((s) => ({ ...s, rotation }));
        });
    }

    return (
        <div
            ref={slotRef}
            className={`${styles.slot} ${className}`}
            style={{ "--box-ratio": aspectRatio, zIndex: onTop ? 1 : 0 } as CSSProperties}
            aria-hidden="true"
        >
            <div
                ref={boxRef}
                className={styles.box}
                data-selected={selected || undefined}
                style={{
                    width: `${shape.w * 100}%`,
                    aspectRatio: `${shape.w} / ${shape.h}`,
                    transform: `translate(${shape.x}px, ${shape.y}px) rotate(${shape.rotation}deg)`,
                }}
                onPointerDown={startMove}
                onDoubleClick={() => setShape(home)}
            >
                {/* Outline, resize handles and rotate handle. Always in the page; the
                    stylesheet shows them on hover and while the box is selected, except
                    the rotate line and handle, which show only while selected. */}
                <div className={styles.controls}>
                    <div className={styles.outline} />
                    {HANDLES.map(({ name, hx, hy }) => (
                        <div
                            key={name}
                            className={`${styles.handle} ${styles[`handle_${name}`]}`}
                            onPointerDown={(e) => startResize(e, hx, hy)}
                        />
                    ))}
                    <div className={styles.rotateLine} />
                    <div className={styles.rotateHandle} onPointerDown={startRotate} />
                </div>
            </div>
        </div>
    );
}
