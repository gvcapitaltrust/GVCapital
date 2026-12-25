"use client";

import { useState } from "react";
import { ChevronDown, ShieldCheck, UserRound } from "lucide-react";
import { AMOUNTS, EMPLOYMENTS, ID_TYPES, INDUSTRIES, PURPOSES, SOURCES, countryName, labelOf } from "@/app/verify/options";

/** Stored as text, a list, or a list saved as text. */
export function listText(value: unknown, lang: "en" | "zh"): string {
    const text = (list: unknown[]) => list.map((item) => labelOf(SOURCES, String(item), lang)).join(", ");
    if (Array.isArray(value)) return text(value);
    if (typeof value !== "string") return "-";
    try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return text(parsed);
    } catch { /* plain text */ }
    return labelOf(SOURCES, value, lang) || "-";
}

/** The client's own details, closed until they open it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function MyDetails({ user, lang }: { user: any; lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const [open, setOpen] = useState(false);
    const kyc = user?.kyc_data ?? {};
    const groups: [string, [string, string | undefined | null][]][] = [
        [zh ? "个人信息" : "Personal details", [
            [zh ? "全名" : "Full name", kyc.full_name || user?.full_name],
            [zh ? "身份证件" : "ID document", labelOf(ID_TYPES, kyc.id_type, lang)],
            [zh ? "电话号码" : "Phone number", kyc.phone || user?.phone],
            [zh ? "地址" : "Address", [kyc.address, countryName(kyc.country, lang)].filter(Boolean).join(", ")],
        ]],
        [zh ? "投资信息" : "Investment details", [
            [zh ? "就业状态" : "Employment status", [labelOf(EMPLOYMENTS, kyc.employment_status, lang), labelOf(INDUSTRIES, kyc.industry, lang)].filter(Boolean).join(", ")],
            [zh ? "年收入" : "Annual income", labelOf(AMOUNTS, kyc.annual_income, lang)],
            [zh ? "资产净值" : "Net worth", labelOf(AMOUNTS, kyc.total_wealth, lang)],
            [zh ? "资金来源" : "Source of funds", listText(kyc.source_of_wealth, lang)],
        ]],
        [zh ? "银行户口" : "Bank account", [
            [zh ? "银行" : "Bank", kyc.bank_name || user?.bank_name],
            [zh ? "户口号码" : "Account number", kyc.account_number || user?.account_number],
            [zh ? "户口持有人" : "Account holder", kyc.bank_account_holder || user?.bank_account_holder],
            [zh ? "开户目的" : "Purpose of account", labelOf(PURPOSES, kyc.account_purpose, lang)],
        ]],
    ];

    return (
        <section className="rounded-2xl border border-gray-200 bg-white text-xs text-gray-600">
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left sm:px-4">
                <UserRound aria-hidden className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-sm font-semibold text-gray-900">{zh ? "我的资料" : "My details"}</span>
                <ShieldCheck aria-hidden className="h-4 w-4 shrink-0 text-emerald-700" />
                <span className="font-semibold text-emerald-800">{zh ? "身份已验证" : "Identity verified"}</span>
                <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
                <div className="border-t border-gray-100 p-3 sm:p-4">
                    <div className="grid gap-x-6 gap-y-4 md:grid-cols-3">
                        {groups.map(([title, rows]) => (
                            <div key={title} className="min-w-0">
                                <h3 className="mb-1 font-semibold text-gray-900">{title}</h3>
                                <dl className="divide-y divide-gray-100">
                                    {rows.map(([label, value]) => (
                                        <div key={label} className="flex justify-between gap-3 py-1.5">
                                            <dt className="shrink-0">{label}</dt>
                                            <dd className="min-w-0 break-words text-right font-medium text-gray-900">{value || "-"}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        ))}
                    </div>
                    <p className="mt-3">{zh ? "只有您与我们的授权职员可查看这些资料。" : "Only you and our authorised staff can see these details."}</p>
                </div>
            )}
        </section>
    );
}
