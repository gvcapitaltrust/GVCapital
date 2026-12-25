import { isCounted, type LedgerTx } from "./ledger.ts";

const TYPE_ZH: Record<string, string> = { Deposit: "存款", Withdrawal: "提款", Dividend: "股息", Bonus: "奖金", Adjustment: "调整", Penalty: "罚金" };

export const typeLabel = (type: string, lang: "en" | "zh") => (lang === "zh" ? TYPE_ZH[type] : undefined) ?? type;

/** How a deposit was paid. New deposits are all by DuitNow; older ones keep the method they used. */
export function methodLabel(tx: LedgerTx): string {
    const method = String(tx.metadata?.payment_method || "");
    if (method === "duitnow") return "DuitNow Transfer";
    if (method.startsWith("usdt")) return `USDT ${(method.split("_")[1] || "").toUpperCase()}`.trim();
    return method ? "FPX" : "";
}

/** Withdrawals, deductions and penalties leave the account. */
export const isMoneyOut = (tx: LedgerTx): boolean =>
    tx.type === "Withdrawal" || tx.metadata?.adjustment_type === "Decrease" || !!tx.metadata?.is_penalty;

/** The amount as the client sees it: minus for money out. */
export function signedUSD(tx: LedgerTx, forexRate: number) {
    const usd = Number(tx.original_currency_amount || Number(tx.amount) / forexRate);
    return isMoneyOut(tx) ? -Math.abs(usd) : usd;
}

/** Every month from the first transaction to `now`, newest first, with what came in and went out. */
export function groupByMonth<T extends LedgerTx>(txs: T[], forexRate: number, now = new Date()) {
    const dateOf = (tx: T) => new Date(tx.created_at || tx.transfer_date || now);
    const first = txs.reduce((min, tx) => (dateOf(tx) < min ? dateOf(tx) : min), now);
    const count = txs.length && (now.getFullYear() - first.getFullYear()) * 12 + now.getMonth() - first.getMonth() + 1;
    return Array.from({ length: count }, (_, i) => {
        const month = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const rows = txs.filter((tx) => dateOf(tx).getFullYear() === month.getFullYear() && dateOf(tx).getMonth() === month.getMonth());
        return { month, rows, ...inAndOut(rows, forexRate) };
    });
}

export function inAndOut(txs: LedgerTx[], forexRate: number) {
    const amounts = txs.filter(isCounted).map((tx) => signedUSD(tx, forexRate));
    return {
        inUSD: amounts.reduce((sum, usd) => sum + Math.max(0, usd), 0),
        outUSD: amounts.reduce((sum, usd) => sum + Math.max(0, -usd), 0),
    };
}
