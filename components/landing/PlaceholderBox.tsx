"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { RESEND_EVENT, WINDOW_EVENT, type Corner, type WindowDetail } from "@/components/ThemeWindow";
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
// The boxes never leave the screen: moving one stops at the edge, and one
// that was resized or turned partly off it is brought back when let go.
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

function parseRatio(value: string) {
    const [a, b] = value.split("/").map((part) => parseFloat(part));
    return a > 0 && b > 0 ? a / b : 16 / 9;
}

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

// The part of the window the page is drawn in (no scrollbars).
const screen = () => ({ w: document.documentElement.clientWidth, h: document.documentElement.clientHeight });

// Whether the box covers every corner of the screen, and so the whole of it.
function coversScreen(corners: Corner[]) {
    const { w, h } = screen();
    return [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
    ].every((point) => inside(point, corners));
}

// The box, moved the least it needs to stay on screen: a box that fits on
// the screen is kept wholly on it; one that is bigger than the screen (in
// either direction) keeps the screen wholly inside it instead, so no edge of
// the box shows a gap. Either way none of it is lost off the side.
function keptOnScreen(shape: Shape, slot: DOMRect): Shape {
    const corners = cornersOf(slot, shape);
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const { w, h } = screen();
    const shift = (lo: number, hi: number, size: number) =>
        hi - lo <= size ? (lo < 0 ? -lo : hi > size ? size - hi : 0) : lo > 0 ? -lo : hi < size ? size - hi : 0;
    const dx = shift(Math.min(...xs), Math.max(...xs), w);
    const dy = shift(Math.min(...ys), Math.max(...ys), h);
    return dx || dy ? { ...shape, x: shape.x + dx, y: shape.y + dy } : shape;
}

const tell = (detail: WindowDetail) => window.dispatchEvent(new CustomEvent<WindowDetail>(WINDOW_EVENT, { detail }));

// A grey box that, while the mouse is over it, it is selected or it is being
// dragged, is a window into the other theme: through it the page shows as it looks at
// night by day, and by day at night (the view is a second copy of the page,
// components/ThemeWindow.tsx, cut to the box's outline, which the box keeps
// informed of its four corners while it is open). It works like an object in
// a design tool: hovering shows its outline and the eight resize handles, so
// it is clear it can be picked up. Drag it to move it, drag one of the eight
// handles to resize it (it always keeps its shape), and, once it is clicked,
// drag the round handle that appears above it to rotate (hold Shift to snap).
// Double-click puts it back.
// Stretch it until it is big enough to cover the whole screen and the site
// switches to that theme for good: the box slides to cover the screen, which
// it was already showing in the other theme, so nothing visibly changes but
// the box, which goes back to its starting spot.
//
// A box that was touched stays "selected" (handles showing) until a click
// elsewhere or Escape, so the handles do not vanish mid-drag or on touch
// screens, which have no hover. The box is decorative, so screen readers skip it.
//
// The outer "slot" keeps the box's original place in the layout, so moving or
// resizing the box never pushes the rest of the page around. The outline and
// handles are drawn in a layer above the whole page (Shell.tsx), in a frame
// that copies the box's place, size and angle, so they stay on top of the view.
export default function PlaceholderBox({ aspectRatio = "16 / 9", className = "" }: Props) {
    const ratio = parseRatio(aspectRatio);
    const home: Shape = { x: 0, y: 0, w: 1, h: 1 / ratio, rotation: 0 };
    const id = useId();

    const slotRef = useRef<HTMLDivElement>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    // Stops the gesture in progress (set while the mouse / finger is down).
    const stopGesture = useRef<(() => void) | null>(null);
    const gesture = useRef<Gesture | null>(null);

    const [shape, setShape] = useState<Shape>(home);
    const shapeRef = useRef(shape);
    const [selected, setSelected] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [dragging, setDragging] = useState(false);
    // The view through the box is open while the mouse is over it, it is
    // selected (clicked, until a click elsewhere or Escape) or it is being dragged.
    const open = hovered || selected || dragging;
    const openRef = useRef(open);
    const [onTop, setOnTop] = useState(false);
    // The layer the outline and handles are drawn in, and where the slot is within it.
    const [controlsLayer, setControlsLayer] = useState<HTMLElement | null>(null);
    const [slotPlace, setSlotPlace] = useState<{ left: number; top: number; width: number } | null>(null);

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
            const target = e.target as Node;
            if (!slotRef.current?.contains(target) && !(target instanceof Element && target.closest(`[data-box-frame="${id}"]`))) setSelected(false);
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
    }, [selected, id]);

    // Clean up if the page is left mid-drag.
    useEffect(() => () => stopGesture.current?.(), []);

    // Where the box is, for the view through it and for the frame that holds
    // its handles: taken when the page is laid out, again when the window is
    // resized or the fonts arrive (the layout moves), when the view asks, and
    // (below) every time the box changes.
    useEffect(() => {
        const slot = slotRef.current;
        if (!slot) return;
        const layer = slot.closest("[data-shell]")?.querySelector<HTMLElement>("[data-box-controls]") ?? null;
        setControlsLayer(layer);
        const place = () => {
            const rect = slot.getBoundingClientRect();
            const base = layer?.getBoundingClientRect();
            if (base) setSlotPlace({ left: rect.left - base.left, top: rect.top - base.top, width: rect.width });
            if (openRef.current) tell({ id, corners: cornersOf(rect, shapeRef.current) });
        };
        place();
        document.fonts?.ready.then(place, () => undefined);
        window.addEventListener("resize", place);
        window.addEventListener(RESEND_EVENT, place);
        return () => {
            window.removeEventListener("resize", place);
            window.removeEventListener(RESEND_EVENT, place);
            tell({ id, corners: null });
        };
    }, [id]);

    // Every change of the box, and every time the view opens or closes: tell
    // the view where the box is, or that it is closed. If, mid-gesture, the
    // box has grown big enough to cover the whole screen (it would, slid the
    // least it needs to stay on screen), switch the theme and put it back.
    useEffect(() => {
        shapeRef.current = shape;
        openRef.current = open;
        const slot = slotRef.current;
        if (!slot) return;
        const rect = slot.getBoundingClientRect();
        if (gesture.current && coversScreen(cornersOf(rect, keptOnScreen(shape, rect)))) {
            stopGesture.current?.();
            toggleTheme({ snap: true });
            setShape(home);
            setSelected(false);
            setHovered(false);
            return;
        }
        tell({ id, corners: open ? cornersOf(rect, shape) : null });
        // `home` is made afresh each render but never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shape, open, id]);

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
            gesture.current = null;
            setDragging(false);
            document.documentElement.classList.remove(DRAGGING_CLASS);
            // Resizing and turning can push a box partly off the screen; bring it back.
            const slot = slotRef.current;
            if (kind !== "move" && slot) setShape((s) => keptOnScreen(s, slot.getBoundingClientRect()));
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", stop);
        window.addEventListener("pointercancel", stop);
        stopGesture.current = stop;
        gesture.current = kind;
        setDragging(true);
        // Big plus cursor everywhere until the mouse is released (see app/globals.css).
        document.documentElement.classList.add(DRAGGING_CLASS);
    }

    // Measurements taken when a gesture begins.
    function measure() {
        const slot = slotRef.current;
        const box = boxRef.current;
        if (!slot || !box) return null;
        return { slot: slot.getBoundingClientRect(), bounds: box.getBoundingClientRect() };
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

        track(e, "move", (ev) => {
            // Follows the pointer, but stops at the edge of the screen.
            const slot = slotRef.current;
            const moved = { ...start, x: start.x + ev.clientX - startX, y: start.y + ev.clientY - startY };
            setShape(slot ? keptOnScreen(moved, slot.getBoundingClientRect()) : moved);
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

    // The box and its frame of handles are the same size and in the same place.
    const boxStyle: CSSProperties = {
        width: `${shape.w * 100}%`,
        aspectRatio: `${shape.w} / ${shape.h}`,
        transform: `translate(${shape.x}px, ${shape.y}px) rotate(${shape.rotation}deg)`,
    };
    // Only a mouse hovers; a finger would leave the handles showing.
    const hover = (on: boolean) => (e: ReactPointerEvent) => {
        if (e.pointerType === "mouse") setHovered(on);
    };

    return (
        <>
            <div
                ref={slotRef}
                className={`${styles.slot} ${className}`}
                style={{ "--box-ratio": aspectRatio, zIndex: onTop ? 1 : 0 } as CSSProperties}
                aria-hidden="true"
            >
                <div
                    ref={boxRef}
                    className={styles.box}
                    style={boxStyle}
                    onPointerDown={startMove}
                    onPointerEnter={hover(true)}
                    onPointerLeave={hover(false)}
                    onDoubleClick={() => setShape(home)}
                />
            </div>
            {/* Outline, resize handles and rotate handle, in the layer above the page.
                The stylesheet shows them on hover and while the box is selected, except
                the rotate line and handle, which show only while selected. */}
            {controlsLayer &&
                slotPlace &&
                createPortal(
                    <div className={styles.ghost} style={{ ...slotPlace, zIndex: onTop ? 1 : 0 }} aria-hidden="true">
                        <div
                            className={styles.frame}
                            style={boxStyle}
                            data-box-frame={id}
                            data-selected={selected || undefined}
                            data-hovered={hovered || undefined}
                            onPointerEnter={hover(true)}
                            onPointerLeave={hover(false)}
                        >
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
                    </div>,
                    controlsLayer
                )}
        </>
    );
}
