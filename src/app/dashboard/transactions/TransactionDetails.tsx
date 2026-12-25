"use client";

import React, { useState } from "react";
import { FileText, LoaderCircle, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import { inLang, notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import ReceiptPreview, { isPdf } from "@/components/ReceiptPreview";
import TxTracker from "@/components/TxTracker";
import { useWalletAddresses } from "@/hooks/useWalletAddresses";
import { withdrawalBreakdown, type LedgerTx } from "@/lib/ledger";
import { supabase } from "@/lib/supabaseClient";
import { signedUSD, typeLabel } from "@/lib/txDisplay";
import { isWalletNetwork } from "@/lib/walletAddresses";
import { usd } from "../usd";

export type ClientTx = LedgerTx & { id: string; ref_id?: string | null; receipt_url?: string | null };

/** One transaction in full: amounts, progress, payment details and the client's own receipt. */
export default function TransactionDetails({ tx, forexRate, lang, onClose }: { tx: ClientTx; forexRate: number; lang: "en" | "zh"; onClose: () => void }) {
    const zh = lang === "zh";
    const { map: walletMap } = useWalletAddresses();
    const [receipt, setReceipt] = useState<"closed" | "loading" | { url: string }>("closed");

    const { grossUSD, penaltyUSD, netUSD } = withdrawalBreakdown(tx, forexRate);
    const method = String(tx.metadata?.payment_method || "");
    const network = method.startsWith("usdt") ? method.split("_")[1] ?? "" : "";
    const sentTo = tx.metadata?.payment_address || (isWalletNetwork(network) ? walletMap[network]?.address : undefined) || "-";

    const rows: [label: string, value: string, className?: string][] = [[zh ? "参考编号" : "Reference number", tx.ref_id || tx.id]];
    if (penaltyUSD > 0) rows.push(
        [zh ? "总金额" : "Gross amount", usd(grossUSD)],
        [zh ? "提前提款罚金" : "Early withdrawal penalty", `- ${usd(penaltyUSD)}`, "text-red-700"],
        [zh ? "实收金额" : "Net amount", usd(netUSD)],
    );
    else rows.push([zh ? "金额" : "Amount", usd(Math.abs(signedUSD(tx, forexRate)))]);
    if (tx.type === "Deposit") {
        // A balance change by staff has no payment method.
        if (method) rows.push([zh ? "付款方式" : "Payment method", network ? `USDT (${network.toUpperCase()})` : zh ? "FPX 网上银行" : "FPX online banking"]);
        if (network) rows.push([zh ? "收款地址" : "Sent to", sentTo, "break-all"]);
        if (tx.metadata?.lock_in_months) rows.push([zh ? "锁定期" : "Lock-in period", zh ? `${tx.metadata.lock_in_months} 个月` : `${tx.metadata.lock_in_months} months`]);
        if (tx.metadata?.remark) rows.push([zh ? "我的备注" : "My remark", tx.metadata.remark, "whitespace-pre-wrap"]);
    }

    const openReceipt = async () => {
        setReceipt("loading");
        const { data, error } = await supabase.storage.from("agreements").createSignedUrl(tx.receipt_url!, 3600);
        if (error || !data) {
            console.error(error);
            setReceipt("closed");
            notify(inLang("Could not open the receipt. Please try again.", "无法打开收据，请重试。"));
            return;
        }
        // Closed while it was loading: stay closed.
        setReceipt((now) => (now === "closed" ? now : { url: data.signedUrl }));
    };

    const close = zh ? "关闭" : "Close";
    return (
        <Dialog label={zh ? "交易详情" : "Transaction details"} onClose={onClose}>
            <div className="max-h-full w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-xs text-gray-600 animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-gray-900">{typeLabel(tx.type ?? "-", lang)}</h2>
                    <IconButton icon={X} label={close} onClick={onClose} />
                </div>
                <TxTracker tx={tx} lang={lang} />
                <dl className="divide-y divide-gray-100 border-t border-gray-100">
                    {rows.map(([label, value, className = ""]) => (
                        <div key={label} className="flex justify-between gap-4 py-2">
                            <dt className="shrink-0">{label}</dt>
                            <dd className={`min-w-0 break-words text-right font-semibold tabular-nums ${className.includes("text-") ? "" : "text-gray-900"} ${className}`}>{value}</dd>
                        </div>
                    ))}
                </dl>
                {tx.type === "Deposit" && tx.receipt_url && (
                    <button type="button" onClick={openReceipt} className="nav-press flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 font-semibold text-gray-700 hover:bg-gray-50">
                        <FileText aria-hidden className="h-4 w-4" />{zh ? "查看收据" : "View receipt"}
                    </button>
                )}
            </div>

            {receipt !== "closed" && (
                <Dialog label={zh ? "收据" : "Receipt"} onClose={() => setReceipt("closed")}>
                    <div className="flex max-h-full w-full max-w-2xl flex-col rounded-2xl bg-white text-xs text-gray-600">
                        <div className="flex items-center justify-between gap-3 border-b border-gray-200 p-3 sm:px-4">
                            <h2 className="text-sm font-semibold text-gray-900">{zh ? "收据" : "Receipt"}</h2>
                            <IconButton icon={X} label={close} onClick={() => setReceipt("closed")} />
                        </div>
                        <div className="flex min-h-[50vh] flex-1 items-center justify-center overflow-y-auto bg-gray-50 p-3">
                            {receipt === "loading"
                                ? <p role="status" className="flex items-center gap-2"><LoaderCircle aria-hidden className="h-4 w-4 animate-spin text-gv-gold" />{zh ? "加载中…" : "Loading…"}</p>
                                : <ReceiptPreview url={receipt.url} isPdf={isPdf(tx.receipt_url)} label={zh ? "收据" : "Receipt"} />}
                        </div>
                    </div>
                </Dialog>
            )}
        </Dialog>
    );
}
