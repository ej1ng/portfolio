"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";

type Props = ComponentProps<typeof Link> & {
    href: string;
    /** Given by the admin page's preview: a click calls this with the link's
     *  address (to switch the previewed page) instead of going there. */
    onFollow?: (href: string) => void;
};

// A nav link. On the site it is an ordinary link; inside the admin page's
// preview it switches the previewed page instead of leaving the admin page.
export default function NavLink({ href, onFollow, onClick, ...props }: Props) {
    const click = (e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (!onFollow || e.defaultPrevented) return;
        e.preventDefault();
        onFollow(href);
    };
    return <Link href={href} onClick={click} {...props} />;
}
