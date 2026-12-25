"use client";

import React, { useEffect, useState } from "react";
import { Download, FileText, Landmark, Plus, ShieldCheck, Trash2, Wallet, UserRound } from "lucide-react";
import { confirmAction, notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { formatDateTime } from "@/lib/dateUtils";
import { payoutMethods, VERIFIED_BANK, type PayoutMethod } from "@/lib/payoutMethods";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@/providers/UserProvider";
import { listText } from "../MyDetails";
import { EMPLOYMENTS, INDUSTRIES, countryName, labelOf } from "@/app/verify/options";
import AddAccount from "./AddAccount";

interface SignedAgreement {
    id: string;
    agreement_version: string;
    signed_name: string;
    signed_at: string;
    signature_certificate_path: string | null;
}

const card = "min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4";

export default function ProfileClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const { userProfile: user, withdrawalMethods, refreshData } = useUser();
    const [adding, setAdding] = useState(false);
    const [busy, setBusy] = useState(false);
    const [agreements, setAgreements] = useState<SignedAgreement[]>([]);
    const [opening, setOpening] = useState<string | null>(null);

    useEffect(() => {
        if (!user?.id) return;
        let cancelled = false;
        (async () => {
            const { data, error } = await supabase
                .from("deposit_agreements")
                .select("id, agreement_version, signed_name, signed_at, signature_certificate_path")
                .eq("user_id", user.id)
                .neq("agreement_version", "grandfathered_v0")
                .order("signed_at", { ascending: false });
            if (cancelled) return;
            if (error) return console.error("[profile] fetch agreements:", error);
            setAgreements((data as SignedAgreement[]) || []);
        })();
        return () => { cancelled = true; };
    }, [user?.id]);

    if (!user) return <PageSkeleton />;

    const openPdf = async (kind: "master" | "certificate", row: SignedAgreement) => {
        if (opening) return;
        setOpening(`${row.id}:${kind}`);
        try {
            const { data } = await supabase.auth.getSession();
            const token = data?.session?.access_token;
            if (!token) return notify(zh ? "登入状态已过期，请重新登入。" : "Session expired. Please log in again.");
            const res = await fetch(`/api/agreements/pdf-url?type=${kind}&version=${encodeURIComponent(row.agreement_version)}`, { headers: { Authorization: `Bearer ${token}` } });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json?.url) return notify(zh ? "无法打开文件。" : json?.error || "Could not open document.");
            window.open(json.url, "_blank", "noopener,noreferrer");
        } catch {
            notify(zh ? "无法打开文件。" : "Could not open document.");
        } finally {
            setOpening(null);
        }
    };

    const methods = payoutMethods(user, withdrawalMethods);
    const change = async (request: PromiseLike<{ error: unknown }>, done: string) => {
        setBusy(true);
        const { error } = await request;
        setBusy(false);
        if (error) {
            console.error("[profile] withdrawal account:", error);
            return notify(zh ? "更改未能保存，请重试。" : "The change was not saved. Please try again.");
        }
        notify(done, "success");
        refreshData();
    };
    // The verified bank account is the main one when no other account is chosen.
    const makeMain = (m: PayoutMethod) => {
        const table = supabase.from("withdrawal_methods");
        return change(m.id === VERIFIED_BANK
            ? table.update({ is_default: false }).eq("user_id", user.id).eq("is_default", true)
            : table.update({ is_default: true }).eq("id", m.id), zh ? "主要提款户口已更改" : "Main withdrawal account changed");
    };
    const remove = async (m: PayoutMethod) => {
        const ok = await confirmAction({
            title: zh ? "删除此提款户口？" : "Remove this withdrawal account?",
            rows: [[m.name, m.kind === "BANK" ? `•••• ${m.number.slice(-4)}` : `${m.number.slice(0, 6)}…${m.number.slice(-6)}`]],
            confirmLabel: zh ? "删除" : "Remove",
            danger: true,
        });
        if (ok) await change(supabase.from("withdrawal_methods").delete().eq("id", m.id), zh ? "提款户口已删除" : "Withdrawal account removed");
    };

    const name = user.fullName || user.username || "";
    const kyc = user.kyc_data ?? {};
    const gender = user.gender === "Male" ? (zh ? "男" : "Male") : user.gender === "Female" ? (zh ? "女" : "Female") : user.gender;
    const groups: [title: string, rows: [label: string, value: string | null | undefined][]][] = [
        [zh ? "个人信息" : "Personal details", [
            [zh ? "姓名" : "Full name", name],
            [zh ? "性别" : "Gender", gender],
            [zh ? "电话号码" : "Phone number", user.phone || kyc.phone],
            [zh ? "国家" : "Country", countryName(user.country || kyc.country, lang)],
        ]],
        [zh ? "职业与资金来源" : "Employment and source of funds", [
            user.occupation ? [zh ? "职业" : "Occupation", user.occupation] : [zh ? "就业状态" : "Employment status", labelOf(EMPLOYMENTS, user.employment_status || kyc.employment_status, lang)],
            [zh ? "行业" : "Industry", labelOf(INDUSTRIES, user.industry || kyc.industry, lang)],
            [zh ? "资金来源" : "Source of funds", listText(user.source_of_wealth ?? kyc.source_of_wealth, lang)],
            [zh ? "风险声明" : "Risk declaration", user.risk_profile || ((user.risk_acknowledged ?? kyc.risk_acknowledged) ? (zh ? "已接受" : "Accepted") : "")],
        ]],
    ];

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <section className={`${card} flex flex-wrap items-center gap-3`}>
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gv-gold/10 text-gv-gold"><UserRound className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1 basis-40">
                    <div className="flex items-center gap-2"><h1 className="min-w-0 break-words text-sm font-semibold text-gray-900">{name}</h1><InfoTip text={zh ? "您可在此添加或删除提款户口。如要更改姓名、电话号码或已验证的银行户口，请联系我们。" : "You can add or remove withdrawal accounts here. To change your name, phone number or verified bank account, please contact us."} /></div>
                    <p className="break-words">@{user.username}</p>
                    <p className="break-all">{user.email}</p>
                </div>
                {user.kyc_status === "Verified" && <p className="flex items-center gap-1.5 font-semibold text-emerald-800"><ShieldCheck aria-hidden className="h-4 w-4" strokeWidth={1.75} />{zh ? "身份已验证" : "Identity verified"}</p>}
            </section>

            <section aria-labelledby="accounts-title">
                <h2 id="accounts-title" className="mb-2 text-sm font-semibold text-gray-900">{zh ? "提款户口" : "Withdrawal accounts"}</h2>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {methods.map((m) => (
                        <li key={m.id} className={`flex min-h-36 min-w-0 flex-col justify-between gap-3 rounded-2xl p-4 text-gray-200 ${m.kind === "BANK" ? "bg-slate-900" : "bg-green-900"}`}>
                            <div className="flex items-start gap-2">
                                {m.kind === "BANK" ? <Landmark aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} /> : <Wallet aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />}
                                <p className="min-w-0 flex-1 break-words font-semibold text-white">{m.name}</p>
                                {m.main && <span className="shrink-0 rounded-full bg-white px-2 py-0.5 font-semibold text-gv-gold">{zh ? "主要" : "Main"}</span>}
                            </div>
                            <div>
                                {m.kind === "BANK"
                                    ? <p className="text-sm font-semibold tabular-nums text-white"><span aria-hidden>•••• •••• </span><span className="sr-only">{zh ? "户口号码末四位 " : "Account number ending "}</span>{m.number.slice(-4)}</p>
                                    : <p className="break-all font-semibold text-white">{m.number}</p>}
                                {m.holder && <p className="mt-0.5 break-words">{m.holder}</p>}
                            </div>
                            <div className="flex min-h-11 items-center justify-between gap-2 lg:min-h-8">
                                {m.main ? <span>{zh ? "提款时预选" : "Selected first when you withdraw"}</span>
                                    : <button type="button" disabled={busy} onClick={() => makeMain(m)} className="nav-press min-h-11 rounded-lg border border-white/40 px-3 font-semibold text-white hover:bg-white/10 disabled:opacity-40 lg:min-h-8">{zh ? "设为主要" : "Make main"}</button>}
                                {m.verified ? <span className="flex items-center gap-1"><ShieldCheck aria-hidden className="h-4 w-4" strokeWidth={1.75} />{zh ? "已验证" : "Verified"}</span>
                                    : <IconButton icon={Trash2} label={zh ? "删除" : "Remove"} disabled={busy} onClick={() => remove(m)} />}
                            </div>
                        </li>
                    ))}
                    <li className="min-w-0">
                        <button type="button" onClick={() => setAdding(true)} className="nav-press flex h-full min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-400 bg-white font-semibold text-gray-700 hover:border-gv-gold hover:text-gv-gold"><Plus aria-hidden className="h-4 w-4" />{zh ? "添加户口" : "Add account"}</button>
                    </li>
                </ul>
            </section>

            <div className="grid gap-3 md:grid-cols-2">
                {groups.map(([title, rows]) => (
                    <section key={title} className={card}>
                        <h2 className="mb-1 text-sm font-semibold text-gray-900">{title}</h2>
                        <dl className="divide-y divide-gray-100">
                            {rows.map(([label, value]) => (
                                <div key={label} className="flex justify-between gap-3 py-2"><dt className="shrink-0">{label}</dt><dd className="min-w-0 break-words text-right font-semibold text-gray-900">{value || "-"}</dd></div>
                            ))}
                        </dl>
                    </section>
                ))}
            </div>

            <section className={card}>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">{zh ? "已签署协议" : "Signed agreements"}<InfoTip text={zh ? "您已在线签署的客户协议。" : "Client agreements you have signed online."} /></h2>
                {agreements.length === 0 ? <p className="py-6 text-center">{zh ? "暂无已签署协议。" : "No signed agreements yet."}</p> : (
                    <ul className="mt-1 divide-y divide-gray-100">
                        {agreements.map((row) => (
                            <li key={row.id} className="flex flex-wrap items-center gap-3 py-3">
                                <FileText aria-hidden className="h-5 w-5 shrink-0 text-gv-gold" strokeWidth={1.75} />
                                <div className="min-w-0 flex-1 basis-40">
                                    <p className="break-words font-semibold text-gray-900">{zh ? "客户协议，版本 " : "Client agreement, version "}{row.agreement_version}</p>
                                    <p className="break-words">{zh ? `签署人：${row.signed_name}，${formatDateTime(row.signed_at)}` : `Signed by ${row.signed_name}, ${formatDateTime(row.signed_at)}`}</p>
                                </div>
                                <button type="button" disabled={!!opening} onClick={() => openPdf("master", row)} className="nav-press min-h-11 rounded-lg border border-gray-300 bg-white px-3 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 lg:min-h-8">{opening === `${row.id}:master` ? (zh ? "正在打开…" : "Opening…") : (zh ? "查看协议 (PDF)" : "View agreement (PDF)")}</button>
                                {row.signature_certificate_path && <IconButton icon={Download} label={zh ? "下载签署记录" : "Download signing record"} disabled={!!opening} onClick={() => openPdf("certificate", row)} />}
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {adding && <AddAccount userId={user.id} first={methods.length === 0} lang={lang} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); refreshData(); }} />}
        </div>
    );
}
