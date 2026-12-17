import Wordmark from "@/components/Wordmark";
import { SITE } from "@/lib/site";
import styles from "./Intro.module.css";

// The "emily jing" wordmark with the short intro line under it. The line is
// written in content/site.json (home.intro), which the admin page edits.
export default function Intro({ className = "" }: { className?: string }) {
    return (
        <header className={`${styles.intro} ${className}`}>
            <Wordmark />
            <p className={styles.text}>{SITE.home.intro}</p>
        </header>
    );
}
