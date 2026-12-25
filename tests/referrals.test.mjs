import test from "node:test";
import assert from "node:assert/strict";
import { rankReferrers } from "../src/lib/referrals.ts";

test("referrers rank by their clients' principal, and each client counts once", () => {
    const ranked = rankReferrers([
        { id: "a", username: "Amy", full_name: "Amy Tan" },
        { id: "b", username: "ben", full_name: "Ben Lim", referred_by: "a", referred_by_username: "ben", total_investment_usd: 100 }, // ID wins
        { id: "c", username: "cat", referred_by_username: " AMY ", total_investment_usd: 300 }, // other letter case
        { id: "d", username: "dan", full_name: "Dan", referred_by: "b", total_investment_usd: 900 },
        { id: "e", username: "eve", full_name: "Eve", referred_by_username: "gone", total_investment_usd: 0 }, // no such referrer now
        { id: "f", username: null },
    ]);
    assert.deepEqual(ranked.map((r) => [r.rank, r.name, r.totalUSD, r.clients.map((c) => c.name)]), [
        [1, "Ben Lim", 900, ["Dan"]],
        [2, "Amy Tan", 400, ["cat", "Ben Lim"]],
        [3, "gone", 0, ["Eve"]],
    ]);
});
