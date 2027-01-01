// Day and night mode. The current theme is data-theme on <html>, set before
// the page paints by the small script in app/layout.tsx and remembered in
// localStorage; the toggle in the nav and the grey boxes (stretched over the
// whole screen) both switch it through here. Anything with its own data-theme
// below <html>, like the other-theme copy of the page seen through the boxes
// (components/ThemeWindow.tsx), takes that theme's colours instead:
// app/globals.css defines them per [data-theme], not only on :root.

export type Theme = "light" | "dark";

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
export const otherTheme = (theme: Theme): Theme => (theme === "dark" ? "light" : "dark");

// The class put on <html> for a moment so the switch is instant: the page's
// background normally fades over 200ms, which would show under a switch that
// is meant to be seamless.
const SNAP_CLASS = "theme-snap";
// Sent on window whenever the theme changes, for anything that draws the
// other theme (components/ThemeWindow.tsx).
export const THEME_EVENT = "themechange";

export function setTheme(next: Theme, { snap = false } = {}) {
    const root = document.documentElement;
    if (snap) root.classList.add(SNAP_CLASS);
    root.dataset.theme = next;
    try {
        localStorage.setItem("theme", next);
    } catch {
        // private browsing: the choice just won't be remembered
    }
    if (snap) {
        // Two frames: the first paints the new theme, the second lets transitions back in.
        requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove(SNAP_CLASS)));
    }
    window.dispatchEvent(new Event(THEME_EVENT));
}

export const toggleTheme = (options?: { snap?: boolean }) => setTheme(otherTheme(currentTheme()), options);
