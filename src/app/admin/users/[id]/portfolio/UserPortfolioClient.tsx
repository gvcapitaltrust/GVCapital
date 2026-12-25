"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AllocationForm from "@/app/admin/portfolio/AllocationForm";
import PageSkeleton from "@/components/PageSkeleton";
import { useAdmin } from "@/providers/AdminProvider";

export default function UserPortfolioClient({ lang }: { lang: "en" | "zh" }) {
    const { id } = useParams();
    const router = useRouter();
    const { users, loading } = useAdmin();
    const user = users.find((u) => u.id === id);

    if (loading) return <PageSkeleton />;
    if (!user) return <p className="py-8 text-center text-xs text-gray-600">{lang === "zh" ? "找不到此客户。" : "Client not found."}</p>;

    return (
        <div className="mx-auto max-w-2xl space-y-3 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    aria-label="Back / 返回"
                    onClick={() => router.back()}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9"
                >
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{lang === "zh" ? "资金分配" : "Fund Allocation"}</h1>
            </div>
            <section className="rounded-2xl border border-gray-200 bg-white p-4">
                <AllocationForm key={user.id} user={user} lang={lang} onSaved={() => router.push(`/admin/portfolio?lang=${lang}`)} />
            </section>
        </div>
    );
}
