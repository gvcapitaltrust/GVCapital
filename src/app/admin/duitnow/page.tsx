import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import DuitNowClient from "./DuitNowClient";

export default async function DuitNowPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
    const lang = (await searchParams).lang === "zh" ? "zh" : "en";
    return (
        <Suspense fallback={<PageSkeleton />}>
            <DuitNowClient lang={lang} />
        </Suspense>
    );
}
