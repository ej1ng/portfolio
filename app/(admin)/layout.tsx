import Shell from "@/components/Shell";

// The admin page has the nav like every other page of the new design, but not
// the grey boxes: they would sit behind the text being edited. (They still
// appear in its preview, which shows the site as it really is.)
export default function AdminLayout({ children }: { children: React.ReactNode }) {
    return <Shell boxes={false}>{children}</Shell>;
}
