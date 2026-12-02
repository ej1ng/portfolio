import Intro from "@/components/landing/Intro";
import styles from "./page.module.css";

// Landing page: the name and the description. The nav and the grey boxes are
// shared by every page, so they live in app/(main)/layout.tsx.
export default function HomePage() {
    return (
        <main className={styles.landing}>
            <Intro className={styles.intro} />
        </main>
    );
}
