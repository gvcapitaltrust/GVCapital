import { ArrowDownToLine, ArrowUpFromLine, Coins } from "lucide-react";
import StatusBadge from "@/components/StatusBadge";
import type { LedgerTx } from "@/lib/ledger";
import { isMoneyOut, signedUSD, typeLabel } from "@/lib/txDisplay";
import { usd } from "./usd";

/** One transaction in a client list: icon, type, date, amount and status. The parent is a flex row. */
export default function TxLine({ tx, date, forexRate, lang, iconClassName = "bg-gv-gold/10 text-gv-gold" }: { tx: LedgerTx; date: string; forexRate: number; lang: "en" | "zh"; iconClassName?: string }) {
    const amount = signedUSD(tx, forexRate);
    const Icon = isMoneyOut(tx) ? ArrowUpFromLine : tx.type === "Deposit" ? ArrowDownToLine : Coins;
    return (
        <>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${iconClassName}`}><Icon aria-hidden className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1">
                <span className="block font-semibold text-gray-900">{typeLabel(tx.type ?? "-", lang)}</span>
                <span className="block">{date}</span>
            </span>
            <span className="flex flex-col items-end gap-1 sm:flex-row-reverse sm:items-center sm:gap-4">
                <span className={`text-right font-semibold tabular-nums sm:w-28 ${tx.status === "Rejected" ? "text-gray-500 line-through" : amount < 0 ? "text-gray-900" : "text-emerald-700"}`}>{amount < 0 ? "-" : "+"}{usd(Math.abs(amount))}</span>
                <StatusBadge status={tx.status} lang={lang} />
            </span>
        </>
    );
}
