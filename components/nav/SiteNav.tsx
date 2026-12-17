import Link from "next/link";
import ThemeToggle from "@/components/nav/ThemeToggle";
import { SITE, type NavLink } from "@/lib/site";
import styles from "./SiteNav.module.css";

type Props = {
    /** The links and their labels. Written in content/site.json (nav), which the admin page edits. */
    links?: NavLink[];
    /** Given by the admin page's preview: a click switches the previewed page instead of following the link. */
    onNavigate?: (href: string) => void;
};

// Nav bar across the top of the page: links on the left, day/night toggle on the right.
// It is laid over the top of the page, so it does not push any content down.
export default function SiteNav({ links = SITE.nav, onNavigate }: Props) {
    return (
        <nav className={styles.nav} aria-label="Main">
            <ul className={styles.links}>
                {links.map((link) => (
                    <li key={link.href}>
                        <Link
                            className={styles.link}
                            href={link.href}
                            onClick={
                                onNavigate &&
                                ((e) => {
                                    e.preventDefault();
                                    onNavigate(link.href);
                                })
                            }
                        >
                            {link.label}
                        </Link>
                    </li>
                ))}
            </ul>
            <ThemeToggle />
        </nav>
    );
}
