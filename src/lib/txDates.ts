/** The dates staff can correct, in the order they happen. */
export const TX_DATES = [
    ["created_at", "Submitted"],
    ["transfer_date", "Transferred"],
    ["approved_at", "Approved"],
    ["released_at", "Paid"],
    ["completed_at", "Completed"],
] as const;
export type TxDateField = (typeof TX_DATES)[number][0];
export type TxDates = Partial<Record<TxDateField, string | null>>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface DatedTx { created_at?: string | null; transfer_date?: string | null; metadata?: any }

/** The first two are columns; the rest are kept in metadata. */
export const datesOf = (tx: DatedTx): TxDates => ({
    created_at: tx.created_at, transfer_date: tx.transfer_date,
    approved_at: tx.metadata?.approved_at, released_at: tx.metadata?.released_at, completed_at: tx.metadata?.completed_at,
});

const time = (value?: string | null) => value ? new Date(value).getTime() : null;

export const changesBetween = (before: TxDates, after: TxDates) => TX_DATES
    .filter(([field]) => time(before[field]) !== time(after[field]))
    .map(([field, label]) => ({ field, label, from: before[field] ?? null, to: after[field] ?? null }));

/** Dates that look wrong. Staff may still save them. */
export function dateWarnings(dates: TxDates, now = new Date()): string[] {
    const set = TX_DATES.flatMap(([field, label]) => { const at = time(dates[field]); return at === null ? [] : [{ field, label, at }]; });
    // A transfer may be made before or after the client submits it.
    const steps = set.filter((s) => s.field !== "transfer_date");
    return [
        ...set.filter((s) => s.at > now.getTime()).map((s) => `${s.label} is in the future.`),
        ...steps.slice(1).flatMap((s, i) => s.at < steps[i].at ? [`${s.label} is before ${steps[i].label}.`] : []),
    ];
}

/** Earlier corrections, newest first. Each record holds the dates as they were before it. */
export function dateHistoryOf(tx: DatedTx) {
    const records: (TxDates & { at: string; by?: string })[] = tx.metadata?.date_history ?? [];
    return records.map((record, i) => ({ at: record.at, by: record.by, changes: changesBetween(record, records[i + 1] ?? datesOf(tx)) }))
        .filter((r) => r.changes.length > 0).reverse();
}
