"use client";

import InfoTip from "@/components/InfoTip";
import { useState } from "react";
import { formatDate } from "@/lib/dateUtils";

interface Props {
    capitalUSD: number;
    lastDepositDate?: Date | string | null;
    unlockDate?: Date | string | null;
    lang: "en" | "zh";
}

/** From the latest deposit to the day all capital unlocks. */
export default function LockTimeline({ capitalUSD, lastDepositDate, unlockDate, lang }: Props) {
    const [now] = useState(() => Date.now());
    const zh = lang === "zh";
    if (!(capitalUSD > 0)) return null;

    const start = lastDepositDate ? new Date(lastDepositDate).getTime() : now;
    const end = unlockDate ? new Date(unlockDate).getTime() : now;
    const locked = !!unlockDate && end > now;
    const percent = locked ? Math.min(100, Math.max(0, Math.round(((now - start) / (end - start)) * 100))) : 100;
    const daysLeft = Math.ceil((end - now) / 86_400_000);

    return (
        <section className="rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-center gap-2"><h3 className="text-sm font-semibold text-gray-900">{zh ? "本金锁定期" : "Lock-in Period"}</h3><InfoTip text={zh ? "每次新存款都会让全部本金的锁定期从该存款日重新计算。" : "Each new deposit restarts the lock-in period for all your principal from the date of that deposit."} /></div>
                <p className="text-xs text-gray-700">
                    {locked ? (zh ? `还剩 ${daysLeft} 天` : `${daysLeft} days left`) : (zh ? "本金可免罚金提取" : "Principal can be withdrawn without penalty")}
                </p>
            </div>
            <div
                role="progressbar"
                aria-label={zh ? "锁定期进度" : "Lock-in progress"}
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-4 h-2 overflow-hidden rounded-full bg-gray-200"
            >
                <div className={`h-full rounded-full ${locked ? "bg-gv-gold" : "bg-emerald-600"}`} style={{ width: `${percent}%` }} />
            </div>
            {locked && (
                <div className="mt-2 flex justify-between gap-3 text-xs text-gray-600">
                        <span>{zh ? "最近一次存款" : "Latest deposit"}<br /><strong className="font-semibold text-gray-900">{formatDate(new Date(start))}</strong></span>
                        <span className="text-right">{zh ? "可免罚金提取日期" : "Withdraw without penalty from"}<br /><strong className="font-semibold text-gray-900">{formatDate(new Date(end))}</strong></span>
                    </div>
            )}
        </section>
    );
}
