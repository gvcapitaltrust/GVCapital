import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import WalletAddressesClient from "./WalletAddressesClient";

export default async function WalletAddressesPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
    const lang = (await searchParams).lang === "zh" ? "zh" : "en";
    return (
        <Suspense fallback={<PageSkeleton />}>
            <WalletAddressesClient lang={lang} />
        </Suspense>
    );
}
