"use client";

import React, { useEffect, useState } from "react";
import { BriefcaseBusiness, CircleCheck, CircleX, FileX2, IdCard, Landmark, ListChecks, Maximize2, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import { confirmAction } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import ReceiptPreview, { isPdf } from "@/components/ReceiptPreview";
import RejectButton from "@/components/RejectButton";
import StatusBadge from "@/components/StatusBadge";
import TierMedal from "@/components/TierMedal";
import { supabase } from "@/lib/supabaseClient";
import { getTierByAmount } from "@/lib/tierUtils";

const ID_TYPES_ZH: Record<string, string> = {
    "ID Card": "身份证", "Driver's License": "驾驶执照", Passport: "护照", "Military ID": "军人证", "Residence Permit": "居留证",
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const idTypeName = (user: any, lang: "en" | "zh") => {
    const type = user.kyc_data?.id_type;
    return (lang === "zh" && ID_TYPES_ZH[type]) || type || "-";
};

/** Storage paths of the documents this client must provide. A passport has no back page. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const kycDocuments = (user: any): { id: "front" | "back" | "bank"; path?: string | null }[] => [
    { id: "front", path: user.kyc_id_front },
    ...(user.kyc_id_back || user.kyc_data?.id_type !== "Passport" ? [{ id: "back" as const, path: user.kyc_id_back }] : []),
    { id: "bank", path: user.bank_statement_url },
];

const asList = (value: unknown): string[] => {
    if (Array.isArray(value)) return value;
    if (!value) return [];
    try {
        const parsed = JSON.parse(String(value));
        if (Array.isArray(parsed)) return parsed;
    } catch { /* plain text */ }
    return [String(value)];
};

function Document({ label, path, lang }: { label: string; path?: string | null; lang: "en" | "zh" }) {
    const zh = lang === "zh";
    // null = loading, "" = could not be opened
    const [url, setUrl] = useState<string | null>(null);
    const [isLarge, setIsLarge] = useState(false);

    useEffect(() => {
        if (!path) return;
        let current = true;
        supabase.storage.from("agreements").createSignedUrl(path, 3600)
            .then(({ data }) => { if (current) setUrl(data?.signedUrl ?? ""); });
        return () => { current = false; };
    }, [path]);

    return (
        <figure>
            <figcaption className="mb-1 text-xs text-gray-600">{label}</figcaption>
            <div className={`relative flex h-44 items-center justify-center overflow-hidden rounded-xl border text-center text-xs ${path ? "border-gray-200 bg-gray-50 text-gray-600" : "border-dashed border-red-300 bg-red-50 text-red-700"}`}>
                {!path ? (
                    <span className="flex flex-col items-center gap-2"><FileX2 aria-hidden className="h-6 w-6" strokeWidth={1.5} />{zh ? "没有上传文件" : "Not uploaded"}</span>
                ) : url ? (
                    <>
                        <ReceiptPreview url={url} isPdf={isPdf(path)} label={label} className="absolute inset-0 m-auto min-h-0!" />
                        <span className="absolute bottom-2 right-2"><IconButton icon={Maximize2} label={`${zh ? "放大" : "Enlarge"}: ${label}`} onClick={() => setIsLarge(true)} /></span>
                    </>
                ) : url === "" ? (
                    <span className="p-3">{zh ? "无法打开此文件。" : "This document could not be opened."}</span>
                ) : (
                    <span className="h-8 w-8 animate-spin rounded-full border-4 border-gv-gold border-t-transparent" />
                )}
            </div>
            {isLarge && url && (
                <Dialog label={label} onClose={() => setIsLarge(false)}>
                    <div className="flex h-full w-full max-w-5xl flex-col gap-2 rounded-2xl bg-white p-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-semibold text-gray-900">{label}</h2>
                            <button type="button" aria-label="Close / 关闭" onClick={() => setIsLarge(false)} className="flex h-11 w-11 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100">
                                <X aria-hidden className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="relative min-h-0 flex-1"><ReceiptPreview url={url} isPdf={isPdf(path)} label={label} className="absolute inset-0 m-auto min-h-0!" /></div>
                    </div>
                </Dialog>
            )}
        </figure>
    );
}

export function Facts({ rows }: { rows: [label: string, value: React.ReactNode][] }) {
    return (
        <dl className="grid grid-cols-2 content-start gap-x-3 gap-y-3 text-xs">
            {rows.map(([label, value]) => (
                <div key={label} className="min-w-0">
                    <dt className="text-gray-600">{label}</dt>
                    <dd className="whitespace-pre-wrap break-words font-semibold text-gray-900">{value || "-"}</dd>
                </div>
            ))}
        </dl>
    );
}

/** One client's application. Each tab puts a document beside the details it must match. */
export default function KycDetails({ user, lang, onApprove, onReject, closeButton }: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    user: any; lang: "en" | "zh"; closeButton?: React.ReactNode;
    onApprove: () => Promise<void>; onReject: (reason: string) => Promise<void>;
}) {
    const zh = lang === "zh";
    const [tab, setTab] = useState<"identity" | "bank" | "income" | "declarations">("identity");
    const [isApproving, setIsApproving] = useState(false);
    const kyc = user.kyc_data ?? {};
    const name = user.full_name || kyc.full_name || user.email;

    const docLabels = zh
        ? { front: "证件正面", back: "证件背面", bank: "银行结单" }
        : { front: "ID front", back: "ID back", bank: "Bank statement" };
    const documents = kycDocuments(user).map((doc) => ({ ...doc, label: docLabels[doc.id] }));
    const showDocs = (docs: typeof documents) => docs.map((doc) => <Document key={doc.id} label={doc.label} path={doc.path} lang={lang} />);

    const tabs = [
        { id: "identity", label: zh ? "身份" : "Identity", icon: IdCard },
        { id: "bank", label: zh ? "银行户口" : "Bank", icon: Landmark },
        { id: "income", label: zh ? "收入" : "Income", icon: BriefcaseBusiness },
        { id: "declarations", label: zh ? "声明" : "Declarations", icon: ListChecks },
    ] as const;
    const declarations: [string, unknown][] = [
        [zh ? "在居住国出生并持有该国国籍" : "Born in and citizen of country of residence", kyc.nationality_match],
        [zh ? "所填资料正确" : "Information is correct", kyc.accuracy_confirmed],
        [zh ? "明白投资风险" : "Understands the risks", kyc.risk_acknowledged],
        [zh ? "不是政治公众人物 (PEP)" : "Not a politically exposed person (PEP)", kyc.is_not_pep],
    ];

    const approve = async () => {
        if (!(await confirmAction({
            title: zh ? "批准此客户的身份验证？" : "Approve this client's verification?",
            rows: [[zh ? "客户" : "Client", name]],
            confirmLabel: zh ? "批准" : "Approve",
        }))) return;
        setIsApproving(true);
        try {
            await onApprove();
        } finally {
            setIsApproving(false);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex items-start gap-3">
                <TierMedal tierId={user.tier?.toLowerCase() || getTierByAmount(user.balance_usd || 0).id} size="xs" />
                <div className="min-w-0 flex-1 text-xs text-gray-600">
                    <p className="break-words text-sm font-semibold text-gray-900">{name}</p>
                    <p className="break-all">@{user.username}</p>
                    <p className="break-all">{zh ? "客户编号：" : "Client ID: "}{user.id}</p>
                </div>
                <StatusBadge status={user.kyc_status} lang={lang} />
                {closeButton}
            </div>

            <div role="group" aria-label={zh ? "申请资料" : "Application details"} className="grid grid-cols-4 gap-1 rounded-xl bg-gray-100 p-1">
                {tabs.map(({ id, label, icon: Icon }) => (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={tab === id}
                        onClick={() => setTab(id)}
                        className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-xs xl:min-h-9 xl:flex-row xl:gap-1.5 ${tab === id ? "bg-white font-semibold text-gv-gold ring-1 ring-gray-200" : "text-gray-700 hover:text-gray-900"}`}
                    >
                        <Icon aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                        {label}
                    </button>
                ))}
            </div>

            {tab === "identity" && (
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-3">{showDocs(documents.filter((doc) => doc.id !== "bank"))}</div>
                    <Facts rows={zh ? [
                        ["全名", name],
                        ["证件类型", idTypeName(user, lang)],
                        ["出生日期", kyc.dob],
                        ["性别", kyc.gender],
                        ["电话号码", user.phone || kyc.phone],
                        ["税务号码", kyc.tax_id],
                        ["国家", user.country || kyc.country],
                        ["城市", kyc.city],
                        ["居住地址", kyc.address],
                    ] : [
                        ["Full name", name],
                        ["ID type", idTypeName(user, lang)],
                        ["Date of birth", kyc.dob],
                        ["Gender", kyc.gender],
                        ["Phone", user.phone || kyc.phone],
                        ["Tax number (TIN)", kyc.tax_id],
                        ["Country", user.country || kyc.country],
                        ["City", kyc.city],
                        ["Residential address", kyc.address],
                    ]} />
                </div>
            )}
            {tab === "bank" && (
                <div className="grid gap-4 sm:grid-cols-2">
                    <div>{showDocs(documents.filter((doc) => doc.id === "bank"))}</div>
                    <Facts rows={[
                        [zh ? "银行名称" : "Bank name", user.bank_name || kyc.bank_name],
                        [zh ? "户口号码" : "Account number", user.account_number || kyc.account_number],
                        [zh ? "户口持有人" : "Account holder", user.bank_account_holder || kyc.bank_account_holder],
                        [zh ? "客户全名" : "Client's full name", name],
                    ]} />
                </div>
            )}
            {tab === "income" && (
                <Facts rows={[
                    [zh ? "开户目的" : "Purpose of account", kyc.account_purpose],
                    [zh ? "就业状况" : "Employment", kyc.employment_status],
                    [zh ? "行业" : "Industry", kyc.industry],
                    [zh ? "净资产" : "Net worth", kyc.total_wealth],
                    [zh ? "年收入" : "Annual income", kyc.annual_income],
                    [zh ? "预计每年存款" : "Expected yearly deposit", kyc.yearly_deposit],
                    [zh ? "资金来源" : "Source of funds", asList(kyc.source_of_wealth).join(", ")],
                ]} />
            )}
            {tab === "declarations" && (
                <ul className="space-y-3 text-xs">
                    {declarations.map(([label, agreed]) => (
                        <li key={label} className="flex items-center gap-2">
                            {agreed ? <CircleCheck aria-hidden className="h-5 w-5 shrink-0 text-emerald-700" strokeWidth={1.75} /> : <CircleX aria-hidden className="h-5 w-5 shrink-0 text-red-600" strokeWidth={1.75} />}
                            <span className="flex-1 text-gray-900">{label}</span>
                            <span className={`font-semibold ${agreed ? "text-emerald-700" : "text-red-700"}`}>{agreed ? (zh ? "是" : "Yes") : (zh ? "否" : "No")}</span>
                        </li>
                    ))}
                </ul>
            )}

            {user.kyc_status === "Pending" && (
                <div className="grid grid-cols-2 gap-3">
                    <RejectButton
                        lang={lang}
                        title={zh ? "拒绝申请" : "Reject Application"}
                        name={name}
                        placeholder={zh ? "客户会看到此原因" : "The client will see this reason"}
                        onReject={onReject}
                    />
                    <button type="button" disabled={isApproving} onClick={approve} className="nav-press min-h-11 rounded-lg bg-gv-gold text-xs font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{zh ? "批准" : "Approve"}</button>
                </div>
            )}
        </div>
    );
}
