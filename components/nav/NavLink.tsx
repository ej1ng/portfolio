"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ComponentProps, PointerEvent } from "react";

// "/work/" and "/work" are the same page (the site is exported with trailing slashes).
const samePage = (a: string, b: string) => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");

// A nav link that is followed the moment the mouse arrives on it, not only
// when it is clicked. Fingers and pens have no hover, so a tap still works as
// a normal link. Hovering the link for the page already showing does nothing.
export default function NavLink({ href, onPointerEnter, ...props }: ComponentProps<typeof Link> & { href: string }) {
    const router = useRouter();
    const pathname = usePathname();
    const hover = (e: PointerEvent<HTMLAnchorElement>) => {
        onPointerEnter?.(e);
        if (e.pointerType !== "mouse" || e.defaultPrevented) return;
        if (!samePage(pathname, href)) router.push(href);
    };
    return <Link href={href} onPointerEnter={hover} {...props} />;
}
