"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent, PointerEvent } from "react";

// "/work/" and "/work" are the same page (the site is exported with trailing slashes).
const samePage = (a: string, b: string) => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");

type Props = ComponentProps<typeof Link> & {
    href: string;
    /** Given by the admin page's preview: hovering or clicking calls this with
     *  the link's address (to switch the previewed page) instead of going there. */
    onFollow?: (href: string) => void;
};

// A nav link that is followed the moment the mouse arrives on it, not only
// when it is clicked. Fingers and pens have no hover, so a tap still works as
// a normal link. Hovering the link for the page already showing does nothing.
export default function NavLink({ href, onFollow, onPointerEnter, onClick, ...props }: Props) {
    const router = useRouter();
    const pathname = usePathname();
    const hover = (e: PointerEvent<HTMLAnchorElement>) => {
        onPointerEnter?.(e);
        if (e.pointerType !== "mouse" || e.defaultPrevented) return;
        if (onFollow) onFollow(href);
        else if (!samePage(pathname, href)) router.push(href);
    };
    const click = (e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (!onFollow || e.defaultPrevented) return;
        e.preventDefault();
        onFollow(href);
    };
    return <Link href={href} onPointerEnter={hover} onClick={click} {...props} />;
}
