import { localToday } from "./fundCalendar.ts";

export interface FundResult {
    id: string;
    snapshot_date: string; // YYYY-MM-DD
    snapshot_type: "daily" | "monthly";
    opening_capital: number | string;
    closing_capital: number | string;
    gain_loss_amount: number | string;
    gain_loss_percent: number | string;
    notes?: string | null;
}

export interface Period {
    key: string; // YYYY-MM or YYYY-MM-DD
    opening: number;
    closing: number;
    gain: number;
    percent: number;
    /** Estimated part of the client; null for results before the client joined. */
    yours: number | null;
    /** A month without its monthly result yet: worked out from the daily results. */
    fromDaily: boolean;
    notes: string[];
}

const compound = (percents: number[]) => (percents.reduce((value, p) => value * (1 + p / 100), 1) - 1) * 100;
const pct = (r: FundResult) => Number(r.gain_loss_percent);

/** The largest fall from a high point, in percent. */
function largestFall(percents: number[]) {
    let value = 1, peak = 1, fall = 0;
    for (const p of percents) {
        value *= 1 + p / 100;
        peak = Math.max(peak, value);
        fall = Math.max(fall, (1 - value / peak) * 100);
    }
    return fall;
}

/**
 * One fund for one client. Returns come from the recorded percentages, never from the
 * fund's size, because money added to a fund is not a gain. All lists are oldest first.
 */
export function fundReport(results: FundResult[], allocatedUSD: number, joinedAt: string | null, today = localToday()) {
    const sorted = [...results].sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
    const joined = joinedAt ? localToday(new Date(joinedAt)) : "";
    const share = (percent: number) => (allocatedUSD * percent) / 100;
    const period = (key: string, rows: FundResult[], percent: number, yours: number | null, fromDaily: boolean): Period => ({
        key, percent, yours, fromDaily,
        opening: Number(rows[0].opening_capital),
        closing: Number(rows[rows.length - 1].closing_capital),
        gain: rows.reduce((sum, r) => sum + Number(r.gain_loss_amount), 0),
        notes: rows.flatMap((r) => r.notes || []),
    });

    const dailyRows = sorted.filter((r) => r.snapshot_type === "daily");
    // The money starts to earn the day after it joins.
    const isYours = (r: FundResult) => r.snapshot_date > joined;
    const days = dailyRows.map((r) => period(r.snapshot_date, [r], pct(r), isYours(r) ? share(pct(r)) : null, false));

    const months = [...new Set(sorted.map((r) => r.snapshot_date.slice(0, 7)))].map((month) => {
        const daily = dailyRows.filter((r) => r.snapshot_date.startsWith(month));
        const monthly = sorted.filter((r) => r.snapshot_type === "monthly" && r.snapshot_date.startsWith(month)).at(-1);
        const percent = monthly ? pct(monthly) : compound(daily.map(pct));
        // In the month the client joined, only the days after joining count.
        const mine = daily.filter(isYours);
        const yours = `${month}-01` >= joined ? share(percent)
            : month === joined.slice(0, 7) && mine.length ? share(compound(mine.map(pct))) : null;
        return period(month, monthly ? [monthly] : daily, percent, yours, !monthly);
    });

    const closed = months.filter((m) => !m.fromDaily || m.key < today.slice(0, 7));
    const percents = closed.map((m) => m.percent);
    const own = months.flatMap((m) => m.yours ?? []);
    const total = compound(months.map((m) => m.percent));
    return {
        days, months,
        lastDate: sorted.at(-1)?.snapshot_date ?? null,
        yourGain: own.length ? own.reduce((sum, n) => sum + n, 0) : null,
        latestDay: days.at(-1) ?? null,
        latestMonth: closed.at(-1) ?? months.at(-1) ?? null,
        closedMonths: closed.length,
        profitableMonths: percents.filter((p) => p > 0).length,
        best: percents.length ? Math.max(...percents) : null,
        worst: percents.length ? Math.min(...percents) : null,
        // Days can hide or show a fall that months do not, so take the larger one.
        largestFall: Math.max(largestFall(months.map((m) => m.percent)), largestFall(dailyRows.map(pct))),
        totalReturn: months.length ? total : null,
        // A short history would blow one good month up into a yearly figure.
        annualised: closed.length >= 12 && total > -100 ? (Math.pow(1 + compound(percents) / 100, 12 / closed.length) - 1) * 100 : null,
    };
}
