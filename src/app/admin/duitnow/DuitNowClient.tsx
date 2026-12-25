"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus, QrCode, TriangleAlert } from "lucide-react";
import { confirmAction, notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { formatDateTime } from "@/lib/dateUtils";
import { qrUrlOf, type DuitNowAccount } from "@/lib/duitnow";
import { supabase } from "@/lib/supabaseClient";
import EditAccount, { postDuitNow } from "./EditAccount";

interface Change {
    id: string; network: string; action: string | null; old_address: string | null; new_address: string;
    changed_by_email: string | null; changed_by_name: string | null; changed_at: string; change_reason: string | null;
}

const ACTIONS: Record<string, [en: string, zh: string]> = {
    added: ["Added to the list", "加入名单"],
    changed: ["Details changed", "更改资料"],
    used: ["Now in use", "开始使用"],
};

export default function DuitNowClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const router = useRouter();
    const [version, setVersion] = useState(0); // goes up after each save, to read everything again
    const [accounts, setAccounts] = useState<DuitNowAccount[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [editing, setEditing] = useState<DuitNowAccount | "new" | null>(null);
    const [switching, setSwitching] = useState(false);
    const [changes, setChanges] = useState<Change[]>([]);

    useEffect(() => {
        let current = true;
        supabase
            .from("wallet_addresses")
            .select("*")
            .eq("network", "duitnow")
            .order("bank_name")
            .then(({ data, error }) => {
                if (error) console.error("[duitnow] accounts:", error);
                if (!current) return;
                setFailed(!!error);
                setAccounts(data ?? []);
            });
        supabase
            .from("wallet_address_audit")
            .select("id, network, action, old_address, new_address, changed_by_email, changed_by_name, changed_at, change_reason")
            .order("changed_at", { ascending: false })
            .limit(20)
            .then(({ data }) => { if (current && data) setChanges(data); });
        return () => { current = false; };
    }, [version]);

    if (!accounts) return <PageSkeleton />;
    const account = accounts.find((a) => a.is_active);
    const others = accounts.filter((a) => !a.is_active);

    const use = async (next: DuitNowAccount) => {
        if (!(await confirmAction({
            title: zh ? "使用此户口收款？" : "Use this account for deposits?",
            body: zh ? "客户将立即看到此户口。已取得原户口资料的客户仍可能转账至原户口。" : "Clients will see this account at once. A client who already has the old details may still transfer to the old account.",
            rows: [[zh ? "银行" : "Bank", next.bank_name], [zh ? "户口名称" : "Account name", next.account_name], [zh ? "户口号码" : "Account number", next.address]],
            confirmLabel: zh ? "使用此户口" : "Use this account",
        }))) return;
        setSwitching(true);
        try {
            await postDuitNow("use", { id: next.id });
            notify(zh ? "收款户口已切换。" : "Account switched.", "success");
        } catch (e) {
            notify((e instanceof Error && e.message) || (zh ? "请求失败，请重试。" : "The request failed. Please try again."));
        } finally {
            setSwitching(false);
            setVersion((v) => v + 1);
        }
    };
    const qrUrl = account && qrUrlOf(account);

    return (
        <div className="space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button type="button" aria-label="Back / 返回" onClick={() => router.push(`/admin?lang=${lang}`)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9">
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "DuitNow 收款户口" : "DuitNow Account"}</h1>
                <InfoTip text={zh ? "客户会将存款转入此银行户口。每次更改都会记录。" : "Clients transfer their deposits to this bank account. Every change is recorded."} />
            </div>

            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
                {zh ? "户口号码若有误，客户存款便会汇入他人户口。更改后，请先小额转账测试。" : "If the account number is wrong, client deposits go to someone else's account. Send a small test amount after every change."}
            </p>

            <section className="rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                <div className="flex items-center gap-2">
                    <h2 className="flex-1 text-sm font-semibold text-gray-900">{zh ? "使用中的户口" : "Account in use"}</h2>
                    {account && <IconButton icon={Pencil} label={zh ? "更改户口" : "Change account"} onClick={() => setEditing(account)} />}
                </div>
                {failed ? <p role="alert" className="py-6 text-center text-red-700">{zh ? "无法加载户口，请刷新页面。" : "Could not load the account. Please refresh the page."}</p>
                    : !account ? <p className="py-6 text-center font-semibold text-red-700">{zh ? "没有使用中的户口，客户目前无法存款。" : "No account is in use. Clients cannot make a deposit until you add or choose one."}</p>
                    : (
                        <div className="mt-3 flex flex-wrap items-start gap-4">
                            <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white p-1.5">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {qrUrl ? <img src={qrUrl} alt={zh ? "DuitNow 二维码" : "DuitNow QR code"} className="h-full w-full object-contain" /> : <QrCode aria-hidden className="h-8 w-8 text-gray-400" strokeWidth={1.5} />}
                            </div>
                            <dl className="min-w-0 flex-1 basis-48 space-y-2">
                                {[[zh ? "银行" : "Bank", account.bank_name], [zh ? "户口名称" : "Account name", account.account_name], [zh ? "户口号码" : "Account number", account.address], [zh ? "更新于" : "Updated", `${formatDateTime(account.updated_at)}${account.updated_by_email ? `, ${account.updated_by_email}` : ""}`]].map(([label, value]) => (
                                    <div key={label}><dt>{label}</dt><dd className="wrap-anywhere font-semibold tabular-nums text-gray-900">{value}</dd></div>
                                ))}
                                {!qrUrl && <div className="text-amber-800">{zh ? "没有二维码。客户只能以户口号码转账。" : "No QR code. Clients can only use the account number."}</div>}
                            </dl>
                        </div>
                    )}
            </section>

            {!failed && (
                <section className="rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                    <div className="flex items-center gap-2">
                        <h2 className="flex-1 text-sm font-semibold text-gray-900">{zh ? "其他已保存户口" : "Other saved accounts"}</h2>
                        <IconButton icon={Plus} label={zh ? "添加户口" : "Add account"} onClick={() => setEditing("new")} />
                    </div>
                    {others.length === 0 ? <p className="py-6 text-center">{zh ? "没有其他户口。" : "No other accounts."}</p> : (
                        <ul className="mt-1 divide-y divide-gray-100">
                            {others.map((a) => (
                                <li key={a.id} className="flex items-center gap-2 py-2">
                                    <div className="min-w-0 flex-1 wrap-anywhere">
                                        <p className="font-semibold text-gray-900">{a.bank_name}, <span className="tabular-nums">{a.address}</span></p>
                                        <p>{a.account_name}{!a.qr_path && (zh ? "，没有二维码" : ", no QR code")}</p>
                                    </div>
                                    <button type="button" disabled={switching} aria-label={`${zh ? "使用" : "Use"} ${a.bank_name} ${a.address}`} onClick={() => use(a)} className="nav-press min-h-11 shrink-0 rounded-lg border border-gv-gold px-4 font-semibold text-gv-gold hover:bg-gv-gold/10 disabled:opacity-40 lg:min-h-8">{zh ? "使用" : "Use"}</button>
                                    <IconButton icon={Pencil} label={`${zh ? "更改" : "Change"} ${a.bank_name} ${a.address}`} disabled={switching} onClick={() => setEditing(a)} />
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            <section className="rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                <h2 className="mb-1 text-sm font-semibold text-gray-900">{zh ? "更改记录" : "Change history"}</h2>
                {changes.length === 0 ? <p className="py-6 text-center">{zh ? "暂无更改记录。" : "No changes yet."}</p> : (
                    <ul className="divide-y divide-gray-100">
                        {changes.map((c) => (
                            <li key={c.id} className="space-y-0.5 py-2 wrap-anywhere">
                                <p>{formatDateTime(c.changed_at)}, {c.changed_by_name || c.changed_by_email || "-"}{c.network !== "duitnow" && `, USDT ${c.network.toUpperCase()}`}{c.action && ACTIONS[c.action] && `, ${ACTIONS[c.action][zh ? 1 : 0]}`}</p>
                                {c.old_address && c.old_address !== c.new_address && <p><span className="sr-only">{zh ? "原户口 " : "Old account "}</span><s>{c.old_address}</s></p>}
                                <p className="font-semibold text-gray-900">{c.new_address}</p>
                                {c.change_reason && <p>{zh ? "原因：" : "Reason: "}{c.change_reason}</p>}
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {editing && (
                <EditAccount
                    current={editing === "new" ? null : editing} lang={lang}
                    onClose={() => setEditing(null)}
                    onSaved={(active) => {
                        setEditing(null);
                        setVersion((v) => v + 1);
                        if (active) notify(zh ? "已保存。客户现在看到此户口。" : "Saved. Clients now see this account.", "success");
                        else notify(zh ? "已保存。选择“使用”后客户才会看到此户口。" : "Saved. Clients see this account only after you choose Use.", "success");
                    }}
                />
            )}
        </div>
    );
}
