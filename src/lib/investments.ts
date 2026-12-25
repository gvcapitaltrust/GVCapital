export type FundType = "forex" | "stock" | "other";
export type FundEntryType = "allocation" | "return" | "loss" | "withdrawal" | "reallocation" | "distribution";
export interface FundEntry { fund_type: FundType; transaction_type: FundEntryType; amount_usd: number; target_fund_type?: string | null }

export const FUNDS: Record<FundType, { name: string; code: string; gain: string; loss: string }> = {
    forex: { name: "Forex Trading", code: "1300", gain: "4300", loss: "5300" },
    stock: { name: "Stock Trading", code: "1310", gain: "4310", loss: "5310" },
    other: { name: "Other Investments", code: "1320", gain: "4320", loss: "5320" },
};
const CASH = "1000";

/** The [debit, credit] accounts an entry is booked to, one pair for each step. */
export function bookingOf(type: FundEntryType, fund: FundType, target: FundType): [debit: string, credit: string][] {
    const { code, gain, loss } = FUNDS[fund];
    switch (type) {
        case "allocation": return [[code, CASH]];
        case "return": return [[code, gain]];
        case "loss": return [[loss, code]];
        case "withdrawal": return [[CASH, code]];
        case "reallocation": return [[FUNDS[target].code, code]];
        case "distribution": return [[CASH, code], ["5000", "2100"]];
    }
}

/** How a fund reached its balance, step by step; steps with no amount are left out. */
export function fundSteps(fund: FundType, entries: FundEntry[]) {
    const total = (match: (e: FundEntry) => boolean) => entries.filter(match).reduce((sum, e) => sum + Number(e.amount_usd), 0);
    const own = (type: FundEntryType) => total((e) => e.fund_type === fund && e.transaction_type === type);
    let balance = 0;
    return ([
        ["Placed", own("allocation")],
        ["Transferred in", total((e) => e.transaction_type === "reallocation" && e.target_fund_type === fund)],
        ["Gains", own("return")],
        ["Losses", -own("loss")],
        ["Paid to clients", -own("distribution")],
        ["Withdrawn", -own("withdrawal")],
        ["Transferred out", -own("reallocation")],
    ] as [string, number][]).filter(([, amount]) => amount !== 0).map(([label, amount]) => {
        const from = balance;
        balance += amount;
        return { label, amount, from, to: balance };
    });
}

interface FundClient { id: string; balance_usd?: number | null; dividend_fund?: string | null; is_deactivated?: boolean | null; archived_at?: string | null }

/** Each client's share of a profit payment. Must give the same result as admin_distribute_fund in the database. */
export function fundShares<C extends FundClient>(fund: FundType, amount: number, clients: C[]) {
    const units = (n: number) => BigInt(Math.round(n * 10_000));
    const paid = clients
        .filter((c) => c.dividend_fund === FUNDS[fund].name && Number(c.balance_usd) > 0 && !c.archived_at && !c.is_deactivated)
        .sort((a, b) => Number(a.balance_usd) - Number(b.balance_usd) || (a.id < b.id ? -1 : 1));
    const held = paid.reduce((sum, c) => sum + units(Number(c.balance_usd)), BigInt(0));
    const cents = BigInt(Math.round((amount || 0) * 100));
    let left = cents;
    // The largest holder takes the rounding difference.
    return paid.map((client, i) => {
        const share = i === paid.length - 1 ? left : cents * units(Number(client.balance_usd)) / held;
        left -= share;
        return { client, share: Number(share) / 100 };
    }).reverse();
}
