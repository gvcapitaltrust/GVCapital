// One set of money rules for the client, admin and accounting screens.
// KEEP IN STEP WITH section 5 of supabase_security_money_migration.sql,
// which enforces the same rules (tests/migration.test.mjs compares them).
import { LONG_LOCK_MONTHS, lockMonthsFor } from "./tierUtils.ts";

export const EARLY_WITHDRAWAL_PENALTY = 0.4;

export interface LedgerTx {
    type?: string | null;
    status?: string | null;
    amount?: number | string | null;
    original_currency_amount?: number | string | null;
    created_at?: string | null;
    transfer_date?: string | null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    metadata?: any;
}

const PROFIT_CATEGORIES = ["dividend", "bonus", "profit"];
const lower = (v: unknown) => String(v ?? "").toLowerCase();
const isPaid = (tx: LedgerTx) => tx.status === "Approved" || tx.status === "Completed";
/** On a statement: a withdrawal leaves the balance when requested, everything else counts once approved. */
export const isCounted = (tx: LedgerTx) => (lower(tx.type) === "withdrawal" ? tx.status !== "Rejected" : isPaid(tx));
const category = (tx: LedgerTx) => lower(tx.metadata?.adjustment_category);
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const txUSD = (tx: LedgerTx, forexRate: number) =>
    Number(tx.original_currency_amount ?? Number(tx.amount || 0) / forexRate);

export const isEarning = (tx: LedgerTx) =>
    lower(tx.type) !== "withdrawal" &&
    (["dividend", "bonus"].includes(lower(tx.type)) ||
        PROFIT_CATEGORIES.includes(category(tx)) ||
        (category(tx) !== "capital" && lower(tx.metadata?.reason).includes("dividend")));

export const isCapitalDeposit = (tx: LedgerTx) =>
    ["deposit", "adjustment"].includes(lower(tx.type)) &&
    !PROFIT_CATEGORIES.includes(category(tx)) &&
    tx.metadata?.adjustment_type !== "Decrease" &&
    Number(tx.original_currency_amount ?? tx.amount ?? 0) > 0;

/** Takes money out of capital, not out of the dividend balance. */
export const isCapitalWithdrawal = (tx: LedgerTx) =>
    lower(tx.type) === "withdrawal" &&
    (lower(tx.metadata?.withdrawal_source) === "capital" || category(tx) === "capital");

/** Requested, deducted and paid-out USD of a withdrawal, for every metadata version. */
export function withdrawalBreakdown(tx: LedgerTx, forexRate: number) {
    const m = tx.metadata || {};
    const grossUSD = Math.abs(tx.original_currency_amount == null && m.original_request_amount_usd != null
        ? Number(m.original_request_amount_usd)
        : txUSD(tx, forexRate));
    const penaltyUSD = Number(m.penalty_amount_usd ?? m.original_usd_penalty ?? Number(m.penalty_amount || 0) / forexRate);
    const netUSD = Number(m.final_payout_usd ?? m.original_usd_payout ?? Math.max(0, grossUSD - penaltyUSD));
    return { grossUSD, penaltyUSD, netUSD };
}

/** Calendar months, like Postgres: 31 Aug + 6 months = 28 Feb. */
export function addMonths(date: Date, months: number): Date {
    const d = new Date(date);
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
    return d;
}

const depositDate = (tx: LedgerTx) => new Date(tx.transfer_date || tx.created_at || NaN);

/** The client chose 12 months on this deposit. */
export const choseLongLock = (tx: LedgerTx) => String(tx.metadata?.lock_in_months ?? "") === String(LONG_LOCK_MONTHS);

/** Is the latest deposit on the long lock-in? A new deposit cannot shorten one still running; withdrawing the principal ends it. */
function onLongLock(txs: LedgerTx[]): boolean {
    let until = 0;
    const events = txs
        .filter((tx) => (isPaid(tx) && isCapitalDeposit(tx)) || endsLock(tx))
        .map((tx) => ({ tx, date: endsLock(tx) ? new Date(tx.created_at || NaN) : depositDate(tx) }))
        .filter(({ date }) => !isNaN(date.getTime()))
        .sort((a, b) => a.date.getTime() - b.date.getTime());
    for (const { tx, date } of events) {
        const long = !endsLock(tx) && (choseLongLock(tx) || until > date.getTime());
        until = long ? addMonths(date, LONG_LOCK_MONTHS).getTime() : 0;
    }
    return until > 0;
}

// A client's own withdrawal. Staff corrections do not touch the lock-in.
const endsLock = (tx: LedgerTx) =>
    lower(tx.type) === "withdrawal" && lower(tx.metadata?.withdrawal_source) === "capital" && tx.status !== "Rejected";

export function computeLedger(txs: LedgerTx[], balanceUSD: number, forexRate: number, now = new Date()) {
    const ordered = [...txs].sort(
        (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
    );

    let profitUSD = 0;
    let lifetimeDividendsUSD = 0;
    let totalDepositedUSD = 0;
    let totalWithdrawnUSD = 0;
    let lastDepositDate: Date | null = null;

    for (const tx of ordered) {
        const usd = txUSD(tx, forexRate);
        if (lower(tx.type) === "withdrawal") {
            if (tx.status === "Rejected") continue;
            totalWithdrawnUSD += Math.abs(usd);
            if (!isCapitalWithdrawal(tx)) {
                profitUSD = Math.max(0, profitUSD - Number(tx.metadata?.profit_portion ?? Math.abs(usd)));
            }
        } else if (isPaid(tx) && isEarning(tx)) {
            profitUSD = Math.max(0, profitUSD + usd);
            lifetimeDividendsUSD += usd;
        } else if (isPaid(tx) && isCapitalDeposit(tx)) {
            totalDepositedUSD += usd;
            const date = depositDate(tx);
            if (!isNaN(date.getTime()) && (!lastDepositDate || date > lastDepositDate)) lastDepositDate = date;
        }
    }

    // All capital unlocks together, counted from the latest deposit.
    const lockMonths = lockMonthsFor(balanceUSD, onLongLock(txs));
    const unlockDate = lastDepositDate ? addMonths(lastDepositDate, lockMonths) : null;
    const isLocked = !!unlockDate && unlockDate > now && balanceUSD > 0;

    return {
        profitUSD: round2(profitUSD),
        lifetimeDividendsUSD: round2(lifetimeDividendsUSD),
        totalDepositedUSD: round2(totalDepositedUSD),
        totalWithdrawnUSD: round2(totalWithdrawnUSD),
        lockedCapitalUSD: isLocked ? balanceUSD : 0,
        matureCapitalUSD: isLocked ? 0 : balanceUSD,
        lastDepositDate,
        unlockDate: isLocked ? unlockDate : null,
        lockMonths,
    };
}

/** Capital plus dividends held at the end of `asOf`, rebuilt from history. */
export function balanceAt(txs: LedgerTx[], currentCapitalUSD: number, forexRate: number, asOf: Date): number {
    const isAfter = (tx: LedgerTx) => new Date(tx.created_at || 0) > asOf;
    // Work back from today's capital: older rows may be missing from history.
    const capital = txs.filter(isAfter).reduce((sum, tx) => {
        const usd = Math.abs(txUSD(tx, forexRate));
        if (isPaid(tx) && isCapitalDeposit(tx)) return sum - usd;
        if (isCapitalWithdrawal(tx) && tx.status !== "Rejected") return sum + usd;
        return sum;
    }, currentCapitalUSD);
    const past = txs.filter((tx) => !isAfter(tx));
    return round2(Math.max(0, capital) + computeLedger(past, 0, forexRate, asOf).profitUSD);
}

export type WithdrawalQuote =
    | { ok: true; penaltyUSD: number; payoutUSD: number }
    | { ok: false; reason: "AMOUNT_INVALID" | "INSUFFICIENT" | "LOCKED_PARTIAL" };

/** What request_withdrawal() will do; shown while the client types. */
export function quoteWithdrawal(
    amount: number,
    source: "Dividends" | "Capital",
    funds: { profitUSD: number; balanceUSD: number; isLocked: boolean }
): WithdrawalQuote {
    if (!(amount > 0)) return { ok: false, reason: "AMOUNT_INVALID" };
    const usd = round2(amount);
    if (usd > (source === "Dividends" ? funds.profitUSD : funds.balanceUSD)) return { ok: false, reason: "INSUFFICIENT" };
    if (source === "Dividends" || !funds.isLocked) return { ok: true, penaltyUSD: 0, payoutUSD: usd };
    if (usd !== round2(funds.balanceUSD)) return { ok: false, reason: "LOCKED_PARTIAL" };
    const penaltyUSD = round2(usd * EARLY_WITHDRAWAL_PENALTY);
    return { ok: true, penaltyUSD, payoutUSD: round2(usd - penaltyUSD) };
}

/** Dividends and bonuses paid in each of the last `months` calendar months, oldest first. */
export function monthlyEarnings(txs: LedgerTx[], forexRate: number, months = 12, now = new Date()) {
    return Array.from({ length: months }, (_, i) => {
        const month = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
        const usd = txs.reduce((sum, tx) => {
            const d = new Date(tx.created_at || 0);
            const inMonth = d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
            return inMonth && isPaid(tx) && isEarning(tx) ? sum + txUSD(tx, forexRate) : sum;
        }, 0);
        return { month, usd: round2(usd) };
    });
}

/** Approved deposits and paid withdrawals per month, in USD. Withdrawals count what the client received. */
export function monthlyFlows(deposits: LedgerTx[], withdrawals: LedgerTx[], forexRate: number, months = 6, now = new Date()) {
    return Array.from({ length: months }, (_, i) => {
        const month = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
        const total = (txs: LedgerTx[], value: (tx: LedgerTx) => number) => round2(txs.reduce((sum, tx) => {
            const d = new Date(tx.created_at || 0);
            const inMonth = d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
            return inMonth && isPaid(tx) ? sum + value(tx) : sum;
        }, 0));
        return {
            month,
            deposits: total(deposits, (tx) => txUSD(tx, forexRate)),
            withdrawals: total(withdrawals, (tx) => withdrawalBreakdown(tx, forexRate).netUSD),
        };
    });
}

/** Money in and out between two moments. Opening + every line = closing. */
export function statementFor<T extends LedgerTx>(txs: T[], currentCapitalUSD: number, forexRate: number, start: Date, end: Date) {
    const openingUSD = balanceAt(txs, currentCapitalUSD, forexRate, new Date(start.getTime() - 1));
    const closingUSD = balanceAt(txs, currentCapitalUSD, forexRate, end);
    const rows = txs.filter((tx) => {
        const d = new Date(tx.created_at || 0);
        return isCounted(tx) && d >= start && d <= end;
    });
    const sum = (list: LedgerTx[], value: (tx: LedgerTx) => number) => round2(list.reduce((s, tx) => s + value(tx), 0));
    const withdrawals = rows.filter((tx) => lower(tx.type) === "withdrawal");
    const depositsUSD = sum(rows.filter((tx) => isCapitalDeposit(tx)), (tx) => txUSD(tx, forexRate));
    const earningsUSD = sum(rows.filter((tx) => isEarning(tx)), (tx) => txUSD(tx, forexRate));
    const penaltiesUSD = sum(withdrawals, (tx) => withdrawalBreakdown(tx, forexRate).penaltyUSD);
    const withdrawalsUSD = round2(sum(withdrawals, (tx) => Math.abs(txUSD(tx, forexRate))) - penaltiesUSD);
    const otherUSD = round2(closingUSD - openingUSD - depositsUSD - earningsUSD + withdrawalsUSD + penaltiesUSD);
    return { openingUSD, closingUSD, depositsUSD, earningsUSD, withdrawalsUSD, penaltiesUSD, otherUSD, rows };
}
