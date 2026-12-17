import type { Metadata } from "next";
import ComingSoon from "@/components/ComingSoon";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: SITE.braindump.title };

export default function BraindumpPage() {
    return <ComingSoon title={SITE.braindump.title} note={SITE.braindump.note} />;
}
