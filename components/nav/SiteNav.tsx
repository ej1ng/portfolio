import NavLink from "@/components/nav/NavLink";
import ThemeToggle from "@/components/nav/ThemeToggle";
import { SITE, type NavLink as NavItem } from "@/lib/site";
import styles from "./SiteNav.module.css";

type Props = {
    /** The links and their labels. Written in content/site.json (nav), which the admin page edits. */
    links?: NavItem[];
    /** Given by the admin page's preview: hovering or clicking a link switches the previewed page instead of leaving the admin page. */
    onNavigate?: (href: string) => void;
};

// Nav bar across the top of the page: links on the left, day/night toggle on the right.
// It is laid over the top of the page, so it does not push any content down.
// Hovering a link goes to its page (components/nav/NavLink.tsx) and makes the
// hover sound (data-hover-sound is read by components/Sounds.tsx).
export default function SiteNav({ links = SITE.nav, onNavigate }: Props) {
    return (
        <nav className={styles.nav} aria-label="Main">
            <ul className={styles.links}>
                {links.map((link) => (
                    <li key={link.href}>
                        <NavLink className={styles.link} href={link.href} onFollow={onNavigate} data-hover-sound>
                            {link.label}
                        </NavLink>
                    </li>
                ))}
            </ul>
            <ThemeToggle />
        </nav>
    );
}
