import Intro from "@/components/landing/Intro";
import { SITE } from "@/lib/site";
import styles from "./Landing.module.css";

// The landing page: the name and the description. The nav and the grey boxes
// are shared by every page, so they live in components/Shell.tsx. The admin
// page's preview renders this with the intro line being edited.
export default function Landing({ intro = SITE.home.intro }: { intro?: string }) {
    return (
        <main className={styles.landing}>
            <Intro className={styles.intro} intro={intro} />
        </main>
    );
}
