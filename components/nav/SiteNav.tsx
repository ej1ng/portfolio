import Link from "next/link";
import ThemeToggle from "@/components/nav/ThemeToggle";
import { SITE } from "@/lib/site";
import styles from "./SiteNav.module.css";

// Nav bar across the top of the page: links on the left, day/night toggle on the right.
// It is laid over the top of the page, so it does not push any content down.
// The link labels are written in content/site.json (nav), which the admin page edits.
export default function SiteNav() {
    return (
        <nav className={styles.nav} aria-label="Main">
            <ul className={styles.links}>
                {SITE.nav.map((link) => (
                    <li key={link.href}>
                        <Link className={styles.link} href={link.href}>
                            {link.label}
                        </Link>
                    </li>
                ))}
            </ul>
            <ThemeToggle />
        </nav>
    );
}
