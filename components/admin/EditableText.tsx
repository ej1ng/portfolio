"use client";

import styles from "./EditableText.module.css";

type Props = {
    value: string;
    onChange: (value: string) => void;
    /** What this text is, for screen readers ("intro line", "work page title"...). */
    label: string;
    /** Allow line breaks (a paragraph). Otherwise Enter finishes editing. */
    multiline?: boolean;
    placeholder?: string;
    /** The class the live site gives this text, so it looks here as it does there. */
    className?: string;
    /** This text differs from what is committed; a dot is shown beside it. */
    pending?: boolean;
};

// A piece of the site's text that can be typed into where it stands. It is
// drawn in the live page's own style, with a faint dashed outline to say it
// can be edited. Underneath is a textarea that grows and shrinks with the
// text: a hidden copy of the text sits in the same grid cell and sets the size.
export default function EditableText({ value, onChange, label, multiline, placeholder = "…", className = "", pending }: Props) {
    return (
        <span className={`${styles.wrap} ${className}`} data-value={value || placeholder} data-pending={pending || undefined}>
            <textarea
                className={styles.field}
                rows={1}
                cols={1}
                value={value}
                placeholder={placeholder}
                aria-label={label}
                spellCheck
                onChange={(e) => onChange(multiline ? e.target.value : e.target.value.replace(/[\r\n]+/g, " "))}
                onKeyDown={(e) => {
                    if (!multiline && e.key === "Enter") {
                        e.preventDefault();
                        e.currentTarget.blur();
                    }
                }}
            />
        </span>
    );
}
