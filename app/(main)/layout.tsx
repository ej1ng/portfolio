import Shell from "@/components/Shell";

// Pages in the new design (home, work, braindump, books) share the nav and the
// grey boxes (components/Shell.tsx). Because both live here in the layout and
// not in a page, they stay on screen (and the boxes keep wherever they were
// dragged) when moving between pages.
export default function MainLayout({ children }: { children: React.ReactNode }) {
    return <Shell>{children}</Shell>;
}
