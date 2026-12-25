"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import GlobalFooter from "@/components/GlobalFooter";

/** Logo, language switch, one card and the footer: the frame of the log in, register and reset password pages. */
export default function AuthPage({ lang, title, children, below }: { lang: "en" | "zh"; title: string; children: React.ReactNode; below?: React.ReactNode }) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const inLang = (code: string) => {
        const params = new URLSearchParams(searchParams?.toString());
        params.set("lang", code);
        return `${pathname}?${params}`;
    };
    return (
        <div className="flex min-h-screen flex-col bg-[#FAFAF8] text-xs text-gray-600">
            <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-6">
                <div className="mb-4 flex items-center justify-between">
                    <Link href={`/?lang=${lang}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/logo.png" alt="GV Capital Trust" className="h-14 w-auto object-contain" />
                    </Link>
                    <nav aria-label={lang === "zh" ? "语言" : "Language"} className="flex rounded-lg border border-gray-200 bg-white p-0.5">
                        {([["en", "English"], ["zh", "中文"]] as const).map(([code, name]) => (
                            <Link key={code} href={inLang(code)} replace scroll={false} lang={code} aria-current={lang === code ? "true" : undefined}
                                className={`flex min-h-10 items-center rounded-md px-3 lg:min-h-8 ${lang === code ? "bg-gv-gold/10 font-semibold text-gv-gold" : "hover:bg-gray-50"}`}>{name}</Link>
                        ))}
                    </nav>
                </div>
                <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
                    <h1 className="text-sm font-semibold text-gray-900">{title}</h1>
                    {children}
                </div>
                {below && <div className="mt-3 space-y-3 text-center">{below}</div>}
            </main>
            <GlobalFooter />
        </div>
    );
}

export const authButton = "nav-press flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-gv-gold px-4 font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-10";
