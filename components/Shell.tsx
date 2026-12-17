import BoxLayer from "@/components/landing/BoxLayer";
import SiteNav from "@/components/nav/SiteNav";
import type { NavLink } from "@/lib/site";
import styles from "./Shell.module.css";

type Props = {
    children: React.ReactNode;
    /** The nav links; the live site's unless given (the admin page's preview gives the draft's). */
    links?: NavLink[];
    /** Given by the preview: a nav link switches the previewed page instead of leaving the admin page. */
    onNavigate?: (href: string) => void;
};

// The frame around every page of the new design (home, work, braindump, books):
// the nav and the grey boxes. On the site it is the layout (app/(main)/layout.tsx),
// so both stay on screen (and the boxes keep wherever they were dragged) when
// moving between pages. The admin page's preview renders one of these too.
export default function Shell({ children, links, onNavigate }: Props) {
    return (
        <div className={styles.shell}>
            <SiteNav links={links} onNavigate={onNavigate} />
            <BoxLayer />
            {children}
        </div>
    );
}
