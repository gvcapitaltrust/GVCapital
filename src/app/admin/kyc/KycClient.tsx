"use client";

import React, { useState } from "react";
import { Files } from "lucide-react";
import PageSkeleton from "@/components/PageSkeleton";
import ReviewLayout from "@/components/ReviewLayout";
import TierMedal from "@/components/TierMedal";
import { getTierByAmount } from "@/lib/tierUtils";
import { useAdmin } from "@/providers/AdminProvider";
import KycDetails, { idTypeName, kycDocuments } from "./KycDetails";

export default function KycClient({ lang }: { lang: "en" | "zh" }) {
    const { kycQueue, kycDrafts, loading, handleApproveKyc, handleRejectKyc } = useAdmin();
    const [view, setView] = useState<"submitted" | "drafts">("submitted");
    const t = {
        en: {
            title: "KYC Verification",
            tip: "Check that the details match the ID document and bank statement before you approve.",
            detailsLabel: "Client Details",
            submitted: "Submitted",
            drafts: "Not submitted",
            noKyc: "No applications to review.",
            noDrafts: "No unfinished applications.",
            documents: "documents uploaded",
        },
        zh: {
            title: "身份验证 (KYC)",
            tip: "批准前，请核对资料与身份证件及银行结单是否一致。",
            detailsLabel: "客户资料",
            submitted: "已提交",
            drafts: "尚未提交",
            noKyc: "没有待审核的申请。",
            noDrafts: "暂无未完成的申请。",
            documents: "份文件已上传",
        },
    }[lang];

    if (loading) return <PageSkeleton />;

    return (
        <ReviewLayout
            title={t.title}
            tip={t.tip}
            detailsLabel={t.detailsLabel}
            none={view === "drafts" ? t.noDrafts : t.noKyc}
            lang={lang}
            items={view === "drafts" ? kycDrafts : kycQueue}
            client={(user) => user}
            needsAction={(user) => user.kyc_status === "Pending"}
            above={
                <div role="group" aria-label={lang === "zh" ? "申请状态" : "Application status"} className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1 text-xs">
                    {([["submitted", kycQueue.length], ["drafts", kycDrafts.length]] as const).map(([key, count]) => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={view === key}
                            onClick={() => setView(key)}
                            className={`min-h-11 rounded-lg px-2 lg:min-h-8 ${view === key ? "bg-white font-semibold text-gv-gold ring-1 ring-gray-200" : "text-gray-700 hover:text-gray-900"}`}
                        >
                            {t[key]} ({count})
                        </button>
                    ))}
                </div>
            }
            row={(user) => {
                const documents = kycDocuments(user);
                const uploaded = documents.filter((doc) => doc.path).length;
                return (
                    <>
                        <TierMedal tierId={user.tier?.toLowerCase() || getTierByAmount(user.balance_usd || 0).id} size="xs" />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-gray-900">{user.full_name || user.email}</span>
                            <span className="block truncate text-gray-600">{idTypeName(user, lang)}, {user.kyc_data?.country || "-"}</span>
                        </span>
                        <span
                            title={`${uploaded}/${documents.length} ${t.documents}`}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold tabular-nums ${uploaded < documents.length ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}
                        >
                            <Files aria-hidden className="h-3.5 w-3.5" />
                            {uploaded}/{documents.length}
                            <span className="sr-only">{t.documents}</span>
                        </span>
                    </>
                );
            }}
        >
            {(user, close, closeButton) => (
                <KycDetails
                    user={user}
                    lang={lang}
                    closeButton={closeButton}
                    onApprove={async () => { if (await handleApproveKyc(user.id)) close(); }}
                    onReject={async (reason) => { if (await handleRejectKyc(user.id, reason)) close(); }}
                />
            )}
        </ReviewLayout>
    );
}
