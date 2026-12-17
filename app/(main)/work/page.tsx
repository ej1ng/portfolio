import type { Metadata } from "next";
import ComingSoon from "@/components/ComingSoon";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: SITE.work.title };

export default function WorkPage() {
    return <ComingSoon title={SITE.work.title} note={SITE.work.note} />;
}
