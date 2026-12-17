import NavLink from "@/components/nav/NavLink";
import ThemeToggle from "@/components/nav/ThemeToggle";
import styles from "./SiteNav.module.css";

const LINKS = [
    { label: "home", href: "/" },
    { label: "work", href: "/work" },
    { label: "braindump", href: "/braindump" },
    { label: "books", href: "/books" },
];

// Nav bar across the top of the page: links on the left, day/night toggle on the right.
// It is laid over the top of the page, so it does not push any content down.
// Hovering a link goes to its page (components/nav/NavLink.tsx) and makes the
// hover sound (data-hover-sound is read by components/Sounds.tsx).
export default function SiteNav() {
    return (
        <nav className={styles.nav} aria-label="Main">
            <ul className={styles.links}>
                {LINKS.map((link) => (
                    <li key={link.href}>
                        <NavLink className={styles.link} href={link.href} data-hover-sound>
                            {link.label}
                        </NavLink>
                    </li>
                ))}
            </ul>
            <ThemeToggle />
        </nav>
    );
}
