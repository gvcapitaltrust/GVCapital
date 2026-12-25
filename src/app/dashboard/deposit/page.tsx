import { Metadata } from "next";
import DepositClient from "./DepositClient";

export const metadata: Metadata = {
    title: "Deposit",
};

export default async function DepositPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
    const lang = (await searchParams).lang === "zh" ? "zh" : "en";
    return <DepositClient lang={lang} />;
}
