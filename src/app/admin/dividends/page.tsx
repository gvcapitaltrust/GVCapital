import type { Metadata } from "next";
import DividendsClient from "./DividendsClient";

export const metadata: Metadata = { title: "Monthly Dividends" };

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
    return <DividendsClient lang={(await searchParams).lang === "zh" ? "zh" : "en"} />;
}
