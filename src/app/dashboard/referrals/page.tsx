import React from "react";
import { Metadata } from "next";
import ReferralsClient from "./ReferralsClient";

export const metadata: Metadata = {
    title: "Referrals",
};

export default async function ReferralsPage({
    searchParams,
}: {
    searchParams: Promise<{ lang?: string }>;
}) {
    const { lang: langParam } = await searchParams;
    const lang = langParam === "zh" ? "zh" : "en";

    return (
        <div className="max-w-7xl mx-auto">
            <ReferralsClient lang={lang} />
        </div>
    );
}
