/** Dates here are plain "YYYY-MM-DD" and months "YYYY-MM", so they compare as text. */
const pad = (n: number) => String(n).padStart(2, "0");

/** Today where the user is. toISOString() would still say yesterday before 8am in Malaysia. */
export const localToday = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export function shiftMonth(month: string, by: number) {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

const weekday = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday is 0
export const isWeekend = (date: string) => weekday(date) > 4;

export function monthDays(month: string) {
    const [y, m] = month.split("-").map(Number);
    return Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${month}-${pad(i + 1)}`);
}

/** The month's days from Monday, with null for the empty places before the first day. */
export function monthCells(month: string, weekends: boolean): (string | null)[] {
    const days = monthDays(month).filter((d) => weekends || !isWeekend(d));
    return [...Array<null>(weekday(days[0])).fill(null), ...days];
}

const plain = (n: number) => Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** An amount in the fund's own currency. */
export const money = (n: number, currency?: string | null) => `${n < 0 ? "-" : ""}${!currency || currency === "USD" ? "$" : currency} ${plain(n)}`;
export const signed = (n: number, currency?: string | null) => `${n < 0 ? "" : "+"}${money(n, currency)}`;
export const percent = (n: number) => `${n < 0 ? "-" : "+"}${Math.abs(n).toFixed(2)}%`;
