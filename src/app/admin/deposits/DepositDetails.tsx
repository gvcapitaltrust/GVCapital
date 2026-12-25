"use client";

import React, { useEffect, useState } from "react";
import { CalendarDays, Landmark, Lock, Maximize2, MessageSquare, type LucideIcon } from "lucide-react";
import ReceiptPreview, { isPdf } from "@/components/ReceiptPreview";
import StatusBadge from "@/components/StatusBadge";
import TierMedal from "@/components/TierMedal";
import TxTracker from "@/components/TxTracker";
import { formatDateTime } from "@/lib/dateUtils";
import { choseLongLock } from "@/lib/ledger";
import { supabase } from "@/lib/supabaseClient";
import { getTierByAmount } from "@/lib/tierUtils";
import { methodLabel } from "@/lib/txDisplay";

const rm = (n: number) => `RM ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Row({ icon: Icon, label, children }: { icon?: LucideIcon; label: string; children: React.ReactNode }) {
    return (
        <div className="flex items-start gap-3">
            {Icon && <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gv-gold/10 text-gv-gold"><Icon className="h-4 w-4" strokeWidth={1.75} /></span>}
            <div className="min-w-0">
                <dt className="text-xs text-gray-600">{label}</dt>
                <dd className="text-xs font-semibold text-gray-900">{children}</dd>
            </div>
        </div>
    );
}

/** Payment slip, details and progress of one deposit. TxReview remounts it per deposit, so a slow slip never shows under another one. */
export default function DepositDetails({ tx, amount, lang, onApprove, onReject, closeButton }: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tx: any; amount: string; lang: "en" | "zh"; onApprove: () => void; onReject: () => void; closeButton?: React.ReactNode;
}) {
    const zh = lang === "zh";
    // null = loading, "" = nothing to show
    const [receiptUrl, setReceiptUrl] = useState<string | null>(tx.receipt_url ? null : "");

    useEffect(() => {
        if (!tx.receipt_url) return;
        let current = true;
        supabase.storage.from("agreements").createSignedUrl(tx.receipt_url, 3600)
            .then(({ data }) => { if (current) setReceiptUrl(data?.signedUrl ?? ""); });
        return () => { current = false; };
    }, [tx.receipt_url]);

    const paidTo = tx.metadata?.payment_address;
    // Ringgit at the rate the server recorded. Staff compare it with the slip and the bank record.
    const toReceive = tx.metadata?.payment_method === "duitnow" ? Number(tx.metadata.amount_myr || 0) : 0;
    const shown = Number(tx.metadata?.shown_myr || 0);

    return (
        <div className="space-y-4">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold tabular-nums text-gray-900">{amount}</p>
                    {toReceive > 0 && <p className="text-sm font-semibold tabular-nums text-gv-gold">{zh ? "应收：" : "To receive: "}{rm(toReceive)}</p>}
                    <p className="break-all text-xs text-gray-600">{zh ? "参考号码：" : "Ref: "}{tx.ref_id}</p>
                </div>
                <StatusBadge status={tx.status} lang={lang} />
                {closeButton}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
                <div className="relative h-72 overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
                    {receiptUrl ? (
                        <>
                            <ReceiptPreview url={receiptUrl} isPdf={isPdf(tx.receipt_url)} label={zh ? "付款单据" : "Payment slip"} className="absolute inset-0 m-auto min-h-0!" />
                            <a
                                href={receiptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={zh ? "以原尺寸打开付款单据" : "Open payment slip in full size"}
                                title={zh ? "以原尺寸打开付款单据" : "Open payment slip in full size"}
                                className="absolute bottom-2 right-2 flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-700 hover:text-gv-gold lg:h-8 lg:w-8"
                            >
                                <Maximize2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                            </a>
                        </>
                    ) : receiptUrl === "" ? (
                        <p className="flex h-full items-center justify-center p-4 text-center text-xs text-gray-600">{zh ? "没有可显示的付款单据。" : "No payment slip to show."}</p>
                    ) : (
                        <div className="flex h-full items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-gv-gold border-t-transparent" /></div>
                    )}
                </div>

                <dl className="space-y-3">
                    <div className="flex items-start gap-3">
                        <TierMedal tierId={tx.profiles?.tier?.toLowerCase() || getTierByAmount(tx.profiles?.balance_usd || 0).id} size="xs" />
                        <Row label={zh ? "客户" : "Client"}>
                            {tx.profiles?.full_name || "-"}
                            <span className="block break-all font-normal text-gray-600">@{tx.profiles?.username}</span>
                        </Row>
                    </div>
                    <Row icon={Landmark} label={zh ? "支付方式" : "Payment method"}>
                        {tx.metadata?.is_adjustment ? (zh ? "由职员调整结余" : "Balance change by staff") : methodLabel(tx) || (zh ? "没有记录" : "Not recorded")}
                        {paidTo && <span className="mt-1 block font-normal text-gray-600">{zh ? "收款户口：" : "Paid to: "}<span className="wrap-anywhere text-gray-900">{paidTo}</span></span>}
                        {toReceive > 0 && Math.abs(shown - toReceive) > 0.011 && (
                            <span className="mt-1 block text-amber-800">{zh ? `客户看到的转账金额是 ${rm(shown)}。汇率可能在提交前已更改。` : `The client was asked for ${rm(shown)}. The rate may have changed before they submitted.`}</span>
                        )}
                    </Row>
                    <Row icon={CalendarDays} label={zh ? "日期" : "Date"}>{formatDateTime(tx.created_at)}</Row>
                    {tx.metadata?.lock_in_months && (
                        <Row icon={Lock} label={zh ? "所选锁定期" : "Lock-in chosen"}>
                            {zh ? `${tx.metadata.lock_in_months} 个月` : `${tx.metadata.lock_in_months} months`}
                            <span className="block font-normal text-gray-600">{choseLongLock(tx) ? (zh ? "可获 Platinum 全年奖金" : "With the Platinum yearly bonus") : (zh ? "不含全年奖金" : "No yearly bonus")}</span>
                        </Row>
                    )}
                    <Row icon={MessageSquare} label={zh ? "客户备注" : "Client's remark"}>
                        <span className="whitespace-pre-wrap break-words">{tx.metadata?.remark || (zh ? "无" : "None")}</span>
                    </Row>
                </dl>
            </div>

            <TxTracker tx={tx} lang={lang} />

            {tx.status === "Pending" && (
                <div className="grid grid-cols-2 gap-3">
                    <button type="button" onClick={onReject} className="nav-press min-h-11 rounded-lg border border-red-300 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 lg:min-h-9">{zh ? "拒绝" : "Reject"}</button>
                    <button type="button" onClick={onApprove} className="nav-press min-h-11 rounded-lg bg-gv-gold text-xs font-semibold text-white hover:bg-gv-gold/90 lg:min-h-9">{zh ? "批准" : "Approve"}</button>
                </div>
            )}
        </div>
    );
}
