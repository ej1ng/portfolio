import Wordmark from "@/components/Wordmark";
import { SITE } from "@/lib/site";
import styles from "./Intro.module.css";

type Props = {
    className?: string;
    /** The line under the name. Written in content/site.json (home.intro), which the admin page edits. */
    intro?: string;
};

// The "emily jing" wordmark with the short intro line under it.
export default function Intro({ className = "", intro = SITE.home.intro }: Props) {
    return (
        <header className={`${styles.intro} ${className}`}>
            <Wordmark />
            <p className={styles.text}>{intro}</p>
        </header>
    );
}
