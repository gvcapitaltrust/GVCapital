const key = (name?: string | null) => (name || "").trim().replace(/\s+/g, " ").toLowerCase();

/** The spelling already in use for this platform, whatever the capital letters or spaces. */
export const platformName = (name: string | null | undefined, known: string[]) =>
    known.find((other) => key(other) === key(name)) ?? (name || "").trim().replace(/\s+/g, " ");

/** Principal per platform, largest first. Clients without one come under the name "". */
export function platformTotals(clients: { portfolio_platform_name?: string | null; balance_usd?: number | null }[]) {
    const known: string[] = [];
    const totals = new Map<string, { name: string; principalUSD: number; clients: number }>();
    for (const client of clients) {
        const name = platformName(client.portfolio_platform_name, known);
        if (!totals.has(name)) {
            totals.set(name, { name, principalUSD: 0, clients: 0 });
            if (name) known.push(name);
        }
        const total = totals.get(name)!;
        total.principalUSD += Number(client.balance_usd || 0);
        total.clients += 1;
    }
    return [...totals.values()].sort((a, b) => b.principalUSD - a.principalUSD || a.name.localeCompare(b.name));
}
