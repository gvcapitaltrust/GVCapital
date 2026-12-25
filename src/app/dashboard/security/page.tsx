import React from "react";
import SecurityClient from "./SecurityClient";

export default async function SecurityPage({
    searchParams,
}: {
    searchParams: Promise<{ lang?: string }>;
}) {
    const { lang: langParam } = await searchParams;
    const lang = langParam === "zh" ? "zh" : "en";

    return (
        <div className="max-w-7xl mx-auto">
            <SecurityClient lang={lang} />
        </div>
    );
}
