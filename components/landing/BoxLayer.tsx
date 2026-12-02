import PlaceholderBox from "@/components/landing/PlaceholderBox";
import styles from "./BoxLayer.module.css";

// The grey boxes. This layer is part of the shared layout (app/(main)/layout.tsx),
// so the boxes appear on every page and are not reset when the page changes.
// It also marks the area the boxes can be dragged around in (data-box-area).
export default function BoxLayer() {
    return (
        <div className={styles.layer} data-box-area>
            <PlaceholderBox className={styles.lower} aspectRatio="503 / 276" />
            <PlaceholderBox className={styles.upper} aspectRatio="366 / 211" />
        </div>
    );
}
