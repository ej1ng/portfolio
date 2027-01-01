import PlaceholderBox from "@/components/landing/PlaceholderBox";
import styles from "./BoxLayer.module.css";

// The boxes. This layer is part of the shared layout (app/(main)/layout.tsx),
// so the boxes appear on every page and are not reset when the page changes.
// (The boxes are kept on the screen, not in this layer, when dragged.)
export default function BoxLayer() {
    return (
        <div className={styles.layer} data-box-area>
            <PlaceholderBox className={styles.lower} aspectRatio="503 / 276" />
            <PlaceholderBox className={styles.upper} aspectRatio="366 / 211" />
        </div>
    );
}
