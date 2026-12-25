import React from "react";
import ProfileClient from "./ProfileClient";

export default async function ProfilePage({
    searchParams,
}: {
    searchParams: Promise<{ lang?: string }>;
}) {
    const { lang: langParam } = await searchParams;
    const lang = langParam === "zh" ? "zh" : "en";

    return (
        <div className="max-w-7xl mx-auto">
            <ProfileClient lang={lang} />
        </div>
    );
}
