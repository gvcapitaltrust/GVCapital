export interface BookAccount { code: string; name: string; type: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense"; normalBalance: "Debit" | "Credit" }
export interface BookBalance<A extends BookAccount = BookAccount> { account: A; totalDebit: number; totalCredit: number; balance: number }
interface Entry { date: string; lines: { accountCode: string; debit: number; credit: number }[] }
export interface Period { startDate: Date | null; endDate: Date | null; label: string }

export const bookAmount = (n: number) => Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Accountants write a minus in brackets. */
export const bookUsd = (n: number) => Math.round(n * 100) < 0 ? `($ ${bookAmount(n)})` : `$ ${bookAmount(n)}`;

export const bookPeriods = (now = new Date()): Period[] => {
    const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999); // entries made later today count too
    return [
        { label: "All Time", startDate: null, endDate: null },
        { label: "This Month", startDate: new Date(now.getFullYear(), now.getMonth(), 1), endDate },
        { label: "This Quarter", startDate: new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1), endDate },
        { label: "This Year", startDate: new Date(now.getFullYear(), 0, 1), endDate },
    ];
};

export const inPeriod = (entry: { date: string }, { startDate, endDate }: Pick<Period, "startDate" | "endDate">) => {
    const at = new Date(entry.date);
    return (!startDate || at >= startDate) && (!endDate || at <= endDate);
};

/** What each account moved over these entries; accounts with no entry are left out. */
export function balancesOf<A extends BookAccount>(chart: A[], entries: Entry[]): BookBalance<A>[] {
    const totals = new Map(chart.map((a) => [a.code, { debit: 0, credit: 0 }]));
    entries.forEach((entry) => entry.lines.forEach((line) => {
        const t = totals.get(line.accountCode);
        if (t) { t.debit += line.debit; t.credit += line.credit; }
    }));
    return chart.map((account) => {
        const { debit, credit } = totals.get(account.code)!;
        return { account, totalDebit: debit, totalCredit: credit, balance: account.normalBalance === "Debit" ? debit - credit : credit - debit };
    }).filter((b) => b.totalDebit > 0 || b.totalCredit > 0);
}

export function incomeOf<A extends BookAccount>(balances: BookBalance<A>[]) {
    const revenue = balances.filter((b) => b.account.type === "Revenue");
    const expenses = balances.filter((b) => b.account.type === "Expense");
    const totalRevenue = sum(revenue);
    const totalExpenses = sum(expenses);
    return { revenue, expenses, totalRevenue, totalExpenses, netIncome: totalRevenue - totalExpenses };
}

/** The position on the last day of the period: every entry up to that day counts, not only the period's own. */
export function balanceSheetOf<A extends BookAccount>(chart: A[], allEntries: Entry[], period: Pick<Period, "startDate" | "endDate">) {
    const upToEnd = balancesOf(chart, allEntries.filter((e) => inPeriod(e, { startDate: null, endDate: period.endDate })));
    const of = (type: BookAccount["type"]) => upToEnd.filter((b) => b.account.type === type);
    const [assets, liabilities, equity] = [of("Asset"), of("Liability"), of("Equity")];
    const netIncome = incomeOf(upToEnd).netIncome;
    const periodIncome = incomeOf(balancesOf(chart, allEntries.filter((e) => inPeriod(e, period)))).netIncome;
    const companyShare = sum(equity) + netIncome;
    return {
        assets, liabilities, equity, companyShare,
        /** Net income made before the period started. */
        earlierIncome: netIncome - periodIncome,
        totalAssets: sum(assets),
        totalLiabilitiesEquity: sum(liabilities) + companyShare,
    };
}

/** One account over the period: starts from the balance brought forward, newest entry first. */
export function ledgerOf<E extends Entry>(account: BookAccount, allEntries: E[], period: Pick<Period, "startDate" | "endDate">) {
    const debitAdds = account.normalBalance === "Debit";
    let [opening, debit, credit, closing] = [0, 0, 0, 0];
    const rows: { entry: E; debit: number; credit: number; change: number; balance: number }[] = [];
    // Same-time entries keep the order they were booked in: a withdrawal request comes before its payout.
    [...allEntries].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).forEach((entry) => {
        const lines = entry.lines.filter((l) => l.accountCode === account.code);
        if (!lines.length || !inPeriod(entry, { startDate: null, endDate: period.endDate })) return;
        const dr = lines.reduce((total, l) => total + l.debit, 0);
        const cr = lines.reduce((total, l) => total + l.credit, 0);
        const change = debitAdds ? dr - cr : cr - dr;
        closing += change;
        if (!inPeriod(entry, period)) { opening = closing; return; }
        debit += dr;
        credit += cr;
        rows.push({ entry, debit: dr, credit: cr, change, balance: closing });
    });
    return { opening, debit, credit, closing, rows: rows.reverse() };
}

/** Client deposits, dividends and withdrawals not yet paid. Unverified deposits are not owed yet. */
const OWED = ["2000", "2100", "2200"];

/** What the company owes one client after each of the client's entries. Entries that do not change it stay in the list. */
export function clientLedgerOf<E extends Entry>(entries: E[], period: Pick<Period, "startDate" | "endDate">) {
    const owed = { code: "owed", name: "Owed to client", type: "Liability", normalBalance: "Credit" } as const;
    return ledgerOf(owed, entries.map((entry) => ({
        entry, date: entry.date,
        lines: [{ accountCode: "owed", debit: 0, credit: 0 }, ...entry.lines.filter((l) => OWED.includes(l.accountCode)).map((l) => ({ ...l, accountCode: "owed" }))],
    })), period);
}

const sum = (balances: { balance: number }[]) => balances.reduce((total, b) => total + b.balance, 0);
