"use client";

import React, { useState } from "react";
import { Check, CircleCheck, Copy, Pencil, QrCode, TriangleAlert } from "lucide-react";
import { inLang, notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import { useQrMatch } from "@/hooks/useQrMatch";
import { formatDateTime } from "@/lib/dateUtils";
import { NETWORK_LABELS, walletQrUrl, type WalletAddressRow, type WalletNetwork } from "@/lib/walletAddresses";

const COLOURS: Record<WalletNetwork, string> = { tron: "bg-red-700", sol: "bg-violet-700", bep20: "bg-yellow-700", erc20: "bg-blue-700" };

export const NetworkBadge = ({ network }: { network: WalletNetwork }) => (
    <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${COLOURS[network] ?? "bg-gray-600"}`}>{NETWORK_LABELS[network]?.en[0]}</span>
);

/** The first and last 6 characters stand out, as those are the ones people compare. */
export const Address = ({ value }: { value: string }) => (
    <span className="break-all font-mono text-gray-900"><mark className="rounded-sm bg-gv-gold/20 text-inherit">{value.slice(0, 6)}</mark>{value.slice(6, -6)}<mark className="rounded-sm bg-gv-gold/20 text-inherit">{value.slice(-6)}</mark></span>
);

export default function WalletCard({ network, row, lang, onEdit }: { network: WalletNetwork; row?: WalletAddressRow; lang: "en" | "zh"; onEdit: () => void }) {
    const zh = lang === "zh";
    const [copied, setCopied] = useState(false);
    const qrUrl = walletQrUrl(row, network, process.env.NEXT_PUBLIC_SUPABASE_URL || "");
    const match = useQrMatch(qrUrl, row?.address ?? "");
    const label = NETWORK_LABELS[network][lang];

    const copy = () => navigator.clipboard.writeText(row!.address).then(
        () => { setCopied(true); setTimeout(() => setCopied(false), 1500); },
        () => notify(inLang("Could not copy. Please select the address and copy it.", "无法复制，请手动选择地址复制。")));

    const [Icon, colour, text] =
        !qrUrl ? [TriangleAlert, "text-red-700", zh ? "没有二维码，请上传。客户目前只能复制地址。" : "No QR code. Please upload one. Clients can only copy the address."] as const
        : match === "match" ? [CircleCheck, "text-emerald-800", zh ? "二维码与地址一致" : "QR code matches the address"] as const
        : match === "different" ? [TriangleAlert, "text-red-700", zh ? "二维码属于另一个地址，已对客户隐藏。请上传正确的二维码。" : "This QR code is for a different address. It is hidden from clients. Please upload the correct one."] as const
        : match === "unreadable" ? [TriangleAlert, "text-amber-800", zh ? "无法读取二维码，已对客户隐藏。请重新上传。" : "The QR code could not be read. It is hidden from clients. Please upload it again."] as const
        : [QrCode, "text-gray-600", zh ? "正在核对二维码…" : "Checking the QR code…"] as const;

    return (
        <section aria-label={label} className="min-w-0 rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600 sm:p-4">
            <div className="flex items-center gap-2">
                <NetworkBadge network={network} />
                <h2 className="min-w-0 flex-1 text-sm font-semibold text-gray-900">{label}</h2>
                {row && <IconButton icon={copied ? Check : Copy} label={copied ? (zh ? "已复制" : "Copied") : (zh ? "复制地址" : "Copy address")} onClick={copy} />}
                <IconButton icon={Pencil} label={zh ? "更改地址" : "Change address"} onClick={onEdit} />
            </div>
            {!row ? <p className="py-6 text-center">{zh ? "尚未设置地址。" : "No address set."}</p> : (
                <div className="mt-3 flex items-start gap-3">
                    <div className={`flex h-24 w-24 shrink-0 items-center justify-center rounded-lg border bg-white p-1.5 ${qrUrl && match === "different" ? "border-red-700" : "border-gray-200"}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {qrUrl ? <img src={qrUrl} alt={zh ? `${label} 二维码` : `${label} QR code`} className="h-full w-full object-contain" /> : <QrCode aria-hidden className="h-8 w-8 text-gray-400" strokeWidth={1.5} />}
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                        <p><Address value={row.address} /></p>
                        <p className={`flex items-start gap-1.5 font-semibold ${colour}`}><Icon aria-hidden className="h-4 w-4 shrink-0" />{text}</p>
                        <p className="break-words">{zh ? "更新于 " : "Updated "}{formatDateTime(row.updated_at)}{row.updated_by_email && `, ${row.updated_by_email}`}</p>
                    </div>
                </div>
            )}
        </section>
    );
}
