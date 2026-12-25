"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { notify } from "@/components/Feedback";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { useWalletAddresses } from "@/hooks/useWalletAddresses";
import { formatDateTime } from "@/lib/dateUtils";
import { supabase } from "@/lib/supabaseClient";
import { NETWORK_LABELS, WALLET_NETWORKS, type WalletNetwork } from "@/lib/walletAddresses";
import EditWallet from "./EditWallet";
import WalletCard, { NetworkBadge } from "./WalletCard";

interface Change {
    id: string; network: WalletNetwork; old_address: string | null; new_address: string;
    changed_by_email: string | null; changed_by_name: string | null; changed_at: string; change_reason: string | null;
}

const short = (a: string) => a.length <= 14 ? a : `${a.slice(0, 6)}…${a.slice(-6)}`;

export default function WalletAddressesClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const router = useRouter();
    const [version, setVersion] = useState(0); // goes up after each save, to read everything again
    const { map, loading, error } = useWalletAddresses(version);
    const [editing, setEditing] = useState<WalletNetwork | null>(null);
    const [changes, setChanges] = useState<Change[]>([]);

    useEffect(() => {
        const load = async () => {
            const { data } = await supabase
                .from("wallet_address_audit")
                .select("id, network, old_address, new_address, changed_by_email, changed_by_name, changed_at, change_reason")
                .order("changed_at", { ascending: false })
                .limit(20);
            if (data) setChanges(data as Change[]);
        };
        load();
        const channel = supabase
            .channel("wallet-audit-sync")
            .on("postgres_changes", { event: "*", schema: "public", table: "wallet_address_audit" }, load)
            .subscribe();
        return () => { supabase.removeChannel(channel); };
    }, [version]);

    if (loading) return <PageSkeleton />;

    return (
        <div className="space-y-3 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button type="button" aria-label="Back / 返回" onClick={() => router.push(`/admin?lang=${lang}`)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9">
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "USDT 收款地址" : "USDT Addresses"}</h1>
                <InfoTip text={zh ? "客户的 USDT 存款将汇入此处的地址。每次更改都会记录。" : "Clients send USDT deposits to the addresses shown here. Every change is recorded."} />
            </div>

            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
                {zh ? "只要一个字符有误，客户存款便会汇入他人钱包，无法追回。启用新地址前，请先小额转账测试。" : "If one character is wrong, client deposits go to someone else's wallet and cannot be recovered. Send a small test amount before you use a new address."}
            </p>

            {error ? <p role="alert" className="rounded-2xl border border-gray-200 bg-white py-8 text-center text-xs text-red-700">{zh ? "无法加载地址，请刷新页面。" : "Could not load the addresses. Please refresh the page."}</p> : (
                <div className="grid gap-3 lg:grid-cols-2">
                    {WALLET_NETWORKS.map((n) => <WalletCard key={n} network={n} row={map[n]} lang={lang} onEdit={() => setEditing(n)} />)}
                </div>
            )}

            <section className="rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600 sm:p-4">
                <h2 className="mb-1 text-sm font-semibold text-gray-900">{zh ? "更改记录" : "Change history"}</h2>
                {changes.length === 0 ? <p className="py-6 text-center">{zh ? "暂无更改记录。" : "No changes yet."}</p> : (
                    <ul className="divide-y divide-gray-100">
                        {changes.map((c) => (
                            <li key={c.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2">
                                <NetworkBadge network={c.network} />
                                <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-gray-900">{NETWORK_LABELS[c.network]?.[lang] ?? c.network}</p>
                                    <p className="break-words">{formatDateTime(c.changed_at)}, {c.changed_by_name || c.changed_by_email || "-"}</p>
                                    {c.change_reason && <p className="break-words">{zh ? "原因：" : "Reason: "}{c.change_reason}</p>}
                                </div>
                                <div className="text-right font-mono">
                                    {c.old_address && c.old_address !== c.new_address && <p title={c.old_address}><span className="sr-only">{zh ? "原地址" : "Old address"} </span><s>{short(c.old_address)}</s></p>}
                                    <p title={c.new_address} className="text-gray-900">{short(c.new_address)}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {editing && (
                <EditWallet
                    network={editing} current={map[editing]?.address} lang={lang}
                    onClose={() => setEditing(null)}
                    onSaved={() => { setEditing(null); setVersion((v) => v + 1); notify(zh ? "收款地址已更改。" : "Address changed.", "success"); }}
                />
            )}
        </div>
    );
}
