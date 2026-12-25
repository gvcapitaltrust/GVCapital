interface Profile {
    id: string;
    username?: string | null;
    full_name?: string | null;
    referred_by?: string | null;
    referred_by_username?: string | null;
    total_investment_usd?: number | null;
}

export interface Referrer {
    id: string;
    username: string;
    name: string;
    /** Highest principal first. */
    clients: { id: string; name: string; principalUSD: number }[];
    totalUSD: number;
    /** 1 is the highest total. */
    rank: number;
}

const key = (username?: string | null) => (username || "").trim().toLowerCase();

/** Everyone who referred a client, highest total principal first. Each client counts once: the saved ID wins, else the username in any letter case. */
export function rankReferrers(profiles: Profile[]): Referrer[] {
    const byId = new Map(profiles.map((p) => [p.id, p]));
    const byUsername = new Map(profiles.filter((p) => key(p.username)).map((p) => [key(p.username), p]));
    const referrers = new Map<string, Omit<Referrer, "rank">>();

    for (const p of profiles) {
        const username = key(p.referred_by_username);
        const profile = byId.get(p.referred_by || "") ?? byUsername.get(username);
        if (!profile && !username) continue;
        const id = profile?.id ?? username; // the referrer's own record may be gone
        const referrer = referrers.get(id) ?? {
            id,
            username: profile?.username || p.referred_by_username?.trim() || "",
            name: profile?.full_name || profile?.username || p.referred_by_username?.trim() || "",
            clients: [],
            totalUSD: 0,
        };
        const principalUSD = Number(p.total_investment_usd || 0);
        referrer.clients.push({ id: p.id, name: p.full_name || p.username || "", principalUSD });
        referrer.totalUSD += principalUSD;
        referrers.set(id, referrer);
    }

    return [...referrers.values()]
        .sort((a, b) => b.totalUSD - a.totalUSD || b.clients.length - a.clients.length || a.name.localeCompare(b.name))
        .map((r, i) => ({ ...r, rank: i + 1, clients: r.clients.sort((a, b) => b.principalUSD - a.principalUSD) }));
}
