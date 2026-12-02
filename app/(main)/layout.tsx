import BoxLayer from "@/components/landing/BoxLayer";
import SiteNav from "@/components/nav/SiteNav";
import styles from "./layout.module.css";

// Pages in the new design (home, work, braindump, books) share the nav and the
// grey boxes. Because both live here in the layout and not in a page, they stay
// on screen (and the boxes keep wherever they were dragged) when moving between pages.
export default function MainLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className={styles.shell}>
            <SiteNav />
            <BoxLayer />
            {children}
        </div>
    );
}
