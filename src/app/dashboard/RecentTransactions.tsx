import Link from "next/link";
import { formatDate } from "@/lib/dateUtils";
import type { LedgerTx } from "@/lib/ledger";
import TxLine from "./TxLine";

/** The newest five transactions, with a link to the rest. */
export default function RecentTransactions({ transactions, forexRate, lang }: { transactions: (LedgerTx & { id: string })[]; forexRate: number; lang: "en" | "zh" }) {
    const zh = lang === "zh";
    return (
        <section className="rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600 sm:p-4">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-gray-900">{zh ? "近期交易" : "Recent transactions"}</h2>
                <Link href={`/dashboard/transactions?lang=${lang}`} className="-my-3 py-3 font-semibold text-gv-gold hover:underline">{zh ? "查看全部" : "View all"}</Link>
            </div>
            {transactions.length === 0 ? <p className="py-6 text-center">{zh ? "暂无交易。" : "No transactions yet."}</p> : (
                <ul className="mt-1 divide-y divide-gray-100">
                    {transactions.slice(0, 5).map((tx) => (
                        <li key={tx.id} className="flex items-center gap-3 py-2">
                            <TxLine tx={tx} date={formatDate(tx.created_at || tx.transfer_date || "")} forexRate={forexRate} lang={lang} />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
