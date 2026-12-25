/** Bank Negara Malaysia's official USD to MYR reference rate, set once each trading day. */
export type ReferenceRate = { rate: number; date: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GetJson = (path: string) => Promise<any | null>; // null when BNM has no records
const PATH = "kl-usd-reference-rate";

/** The newest reference rate. `month` is "YYYY-MM" in Malaysia, for days when BNM gives no latest rate. */
export async function readReferenceRate(getJson: GetJson, month: string): Promise<ReferenceRate | null> {
    const [y, m] = month.split("-").map(Number);
    const lists = [[y, m], m === 1 ? [y - 1, 12] : [y, m - 1]].map(([year, mon]) => `${PATH}/year/${year}/month/${mon}`);
    for (const path of [PATH, ...lists]) {
        const rows = [(await getJson(path))?.data ?? []].flat()
            .map((r) => ({ rate: Number(r.rate), date: String(r.date) }))
            .filter((r) => r.rate > 0)
            .sort((a, b) => b.date.localeCompare(a.date));
        if (rows[0]) return rows[0];
    }
    return null;
}
