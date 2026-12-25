import { Metadata } from "next";
import WithdrawClient from "./WithdrawClient";

export const metadata: Metadata = {
    title: "Withdrawal",
};

export default async function WithdrawPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
    const lang = (await searchParams).lang === "zh" ? "zh" : "en";
    return <WithdrawClient lang={lang} />;
}
