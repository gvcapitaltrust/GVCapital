import test from "node:test";
import assert from "node:assert/strict";
import { bookingOf, fundShares, fundSteps } from "../src/lib/investments.ts";

const e = (fund_type, transaction_type, amount_usd, target_fund_type) => ({ fund_type, transaction_type, amount_usd, target_fund_type });

test("the steps of a fund add up to its balance, transfers included", () => {
    const entries = [e("forex", "allocation", 3000), e("forex", "return", 1030), e("forex", "reallocation", 500, "stock"), e("stock", "loss", 60), e("forex", "distribution", 200), e("forex", "withdrawal", 100)];
    assert.deepEqual(fundSteps("forex", entries).map((s) => [s.label, s.amount, s.to]),
        [["Placed", 3000, 3000], ["Gains", 1030, 4030], ["Paid to clients", -200, 3830], ["Withdrawn", -100, 3730], ["Transferred out", -500, 3230]]);
    assert.deepEqual(fundSteps("stock", entries).map((s) => [s.label, s.to]), [["Transferred in", 500], ["Losses", 440]]);
    assert.deepEqual(fundSteps("other", entries), []);
});

test("client shares add up to the amount paid, and suspended or closed clients get none", () => {
    const c = (id, balance_usd, more) => ({ id, balance_usd, dividend_fund: "Forex Trading", ...more });
    const clients = [c("a", 100), c("b", 100), c("c", 100), c("d", 500, { is_deactivated: true }), c("e", 500, { archived_at: "2026-01-01" }), c("f", 500, { dividend_fund: "Stock Trading" }), c("g", 0)];
    assert.deepEqual(fundShares("forex", 100, clients).map((s) => [s.client.id, s.share]), [["c", 33.34], ["b", 33.33], ["a", 33.33]]);
    assert.deepEqual(fundShares("other", 100, clients), []);
});

test("a payment to clients leaves the fund, then is owed as dividends", () => {
    assert.deepEqual(bookingOf("distribution", "stock", "forex"), [["1000", "1310"], ["5000", "2100"]]);
    assert.deepEqual(bookingOf("reallocation", "stock", "forex"), [["1300", "1310"]]);
});
