export interface RateChange { created_at: string; old_rate: number | string; new_rate: number | string; old_spread?: number | string | null; new_spread?: number | string | null }

/**
 * Chart points, oldest first, ending with today's rate. `changes` is newest first.
 * Changes saved before spreads were recorded take the spread known just after them.
 */
export function ratePoints(changes: RateChange[], rate: number, spread: number, now: number) {
    const point = (time: number, r: number, s: number) => ({ time, rate: r, deposit: +(r + s).toFixed(4), withdrawal: +(r - s).toFixed(4) });
    const points = [point(now, rate, spread)];
    let known = spread;
    for (const c of changes) {
        const after = c.new_spread == null ? known : Number(c.new_spread);
        points.unshift(point(new Date(c.created_at).getTime(), Number(c.new_rate), after));
        known = c.old_spread == null ? after : Number(c.old_spread);
    }
    return points;
}
