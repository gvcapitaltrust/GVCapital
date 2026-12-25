import test from "node:test";
import assert from "node:assert/strict";
import { fundReport } from "../src/lib/fundResults.ts";

const row = (snapshot_type, snapshot_date, opening, percent) => ({
    id: snapshot_date + snapshot_type, snapshot_type, snapshot_date, opening_capital: String(opening), gain_loss_percent: String(percent),
    gain_loss_amount: String(opening * percent / 100), closing_capital: String(opening * (1 + percent / 100)),
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
const TODAY = "2026-12-24";

test("money added to the fund is not a gain", () => {
    const r = fundReport([row("monthly", "2026-10-31", 100000, 1), row("monthly", "2026-11-30", 200000, 1)], 1000, null, TODAY);
    near(r.totalReturn, 2.01);
    near(r.yourGain, 20);
});

test("a client earns nothing from before they joined", () => {
    const rows = [
        row("monthly", "2026-09-30", 100000, 10), row("monthly", "2026-10-31", 110000, 5), row("monthly", "2026-11-30", 115500, 2),
        row("daily", "2026-10-12", 110000, 4), row("daily", "2026-10-15", 114000, 4), row("daily", "2026-10-16", 114000, 1),
    ];
    const joined = new Date(2026, 9, 15, 12).toISOString();
    const r = fundReport(rows, 1000, joined, TODAY);
    assert.deepEqual(r.months.map((m) => m.yours === null ? null : Math.round(m.yours * 100) / 100), [null, 10, 20]);
    near(r.yourGain, 30);
    assert.deepEqual(r.days.map((d) => d.yours), [null, null, 10]);
    assert.equal(fundReport(rows.slice(0, 1), 1000, joined, TODAY).yourGain, null);
    // Joined on the 1st: the whole month counts.
    near(fundReport(rows, 1000, new Date(2026, 10, 1, 12).toISOString(), TODAY).yourGain, 20);
});

test("daily and monthly results of one month are not counted twice, and this month waits for its result", () => {
    const rows = [row("monthly", "2026-11-30", 1000, 2), row("daily", "2026-11-05", 1000, 1), row("daily", "2026-11-06", 1010, 1),
        row("daily", "2026-12-01", 1020, -3), row("daily", "2026-12-02", 1000, 1)];
    const r = fundReport(rows, 1000, null, TODAY);
    assert.equal(r.months.length, 2);
    near(r.months[1].percent, -2.03);
    assert.deepEqual([r.closedMonths, r.profitableMonths, r.latestMonth.key, r.worst], [1, 1, "2026-11", 2]);
    near(r.largestFall, 3);
});

test("the yearly figure needs 12 months", () => {
    const year = (n) => Array.from({ length: n }, (_, i) => row("monthly", `2025-${String(i + 1).padStart(2, "0")}-28`, 1000, 1));
    assert.equal(fundReport(year(11), 1000, null, TODAY).annualised, null);
    near(fundReport(year(12), 1000, null, TODAY).annualised, (1.01 ** 12 - 1) * 100);
});

test("no results", () => {
    const r = fundReport([], 1000, null, TODAY);
    assert.deepEqual([r.months, r.yourGain, r.totalReturn, r.largestFall, r.lastDate, r.latestMonth], [[], null, null, 0, null, null]);
});
