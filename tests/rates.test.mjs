import test from "node:test";
import assert from "node:assert/strict";
import { readReferenceRate } from "../src/lib/marketRate.ts";
import { ratePoints } from "../src/lib/rateHistory.ts";

const bnm = (answers) => async (path) => answers[path] ?? null;
const P = "kl-usd-reference-rate";

test("the reference rate is the newest one, also across the year end", async () => {
    assert.deepEqual(await readReferenceRate(bnm({ [P]: { data: { date: "2026-12-24", rate: 4.153 } } }), "2026-12"), { rate: 4.153, date: "2026-12-24" });
    const december = { [`${P}/year/2026/month/12`]: { data: [{ date: "2026-12-31", rate: 4.1 }, { date: "2026-12-30", rate: 4.2 }] } };
    assert.deepEqual(await readReferenceRate(bnm(december), "2027-01"), { rate: 4.1, date: "2026-12-31" });
    assert.equal(await readReferenceRate(bnm({}), "2027-01"), null);
});

test("the chart uses recorded spreads, and the next known one before that", () => {
    const points = ratePoints([
        { created_at: "2026-12-03T00:00:00Z", old_rate: "4.4", new_rate: "4.3", old_spread: "0.1", new_spread: "0.2" },
        { created_at: "2026-12-01T00:00:00Z", old_rate: "4.5", new_rate: "4.4" },
    ], 4.3, 0.2, Date.parse("2026-12-05T00:00:00Z"));
    assert.deepEqual(points.map((p) => [p.rate, p.deposit, p.withdrawal]), [[4.4, 4.5, 4.3], [4.3, 4.5, 4.1], [4.3, 4.5, 4.1]]);
    assert.equal(ratePoints([], 4.4, 0.2, 1).length, 1);
});
