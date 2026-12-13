"use client";

import { useState } from "react";
import styles from "./StarRating.module.css";

type Props = {
    /** Current rating, 0 (none) to 5. */
    value: number;
    /** Leave out for a display-only rating (the public site). */
    onChange?: (value: number) => void;
};

const MAX = 5;
const STARS = Array.from({ length: MAX }, (_, i) => i + 1);

// Five square tiles, one per star, laid out like the colour swatches on a
// palette card. With onChange: hovering previews a rating, clicking sets it,
// and clicking the star that is already the rating clears it. Without it, the
// tiles just show the rating.
export default function StarRating({ value, onChange }: Props) {
    const [preview, setPreview] = useState<number | null>(null);
    const shown = preview ?? value;

    if (!onChange) {
        return (
            <div className={styles.rating} role="img" aria-label={value ? `${value} out of ${MAX} stars` : "not rated"}>
                {STARS.map((star) => (
                    <span key={star} className={styles.star} data-lit={star <= value || undefined}>
                        <Star />
                    </span>
                ))}
            </div>
        );
    }

    return (
        <div className={styles.rating} role="radiogroup" aria-label="Your rating" onPointerLeave={() => setPreview(null)}>
            {STARS.map((star) => (
                <button
                    key={star}
                    type="button"
                    role="radio"
                    aria-checked={value === star}
                    aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
                    className={styles.star}
                    data-lit={star <= shown || undefined}
                    data-preview={preview !== null || undefined}
                    onPointerEnter={() => setPreview(star)}
                    onFocus={() => setPreview(star)}
                    onBlur={() => setPreview(null)}
                    onClick={() => onChange(star === value ? 0 : star)}
                >
                    <Star />
                </button>
            ))}
        </div>
    );
}

function Star() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.glyph}>
            <path d="M12 2.6l2.9 6.1 6.7.8-4.9 4.6 1.3 6.6L12 17.4l-6 3.3 1.3-6.6-4.9-4.6 6.7-.8z" />
        </svg>
    );
}
