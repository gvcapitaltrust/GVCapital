import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import FundAccountsClient from "./FundAccountsClient";

export default async function FundAccountsPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
    const lang = (await searchParams).lang === "zh" ? "zh" : "en";
    return (
        <Suspense fallback={<PageSkeleton />}>
            <FundAccountsClient lang={lang} />
        </Suspense>
    );
}
