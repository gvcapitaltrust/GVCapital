import test from "node:test";
import assert from "node:assert/strict";
import { groupByMonth, signedUSD, typeLabel } from "../src/lib/txDisplay.ts";

test("money out is shown with a minus, however it was stored", () => {
    assert.equal(signedUSD({ type: "Deposit", original_currency_amount: 50 }, 4), 50);
    assert.equal(signedUSD({ type: "Withdrawal", original_currency_amount: 50 }, 4), -50);
    assert.equal(signedUSD({ type: "Withdrawal", original_currency_amount: -50 }, 4), -50);
    assert.equal(signedUSD({ type: "Adjustment", amount: 40, metadata: { adjustment_type: "Decrease" } }, 4), -10);
    assert.equal(signedUSD({ type: "Dividend", amount: 40 }, 4), 10);
});

test("an unknown type keeps its own name", () => {
    assert.equal(typeLabel("Deposit", "zh"), "存款");
    assert.equal(typeLabel("Other", "zh"), "Other");
    assert.equal(typeLabel("Deposit", "en"), "Deposit");
});

test("months run from the first transaction to now, and count what the statement counts", () => {
    const tx = (type, usd, status, date) => ({ type, original_currency_amount: usd, status, created_at: new Date(...date).toISOString() });
    const months = groupByMonth([
        tx("Withdrawal", 200, "Pending", [2026, 11, 20]),
        tx("Withdrawal", 90, "Rejected", [2026, 11, 19]),
        tx("Deposit", 500, "Pending", [2026, 11, 2]),
        tx("Dividend", 150, "Completed", [2026, 11, 1]),
        tx("Deposit", 3000, "Approved", [2026, 9, 31]),
    ], 4, new Date(2026, 11, 31));
    assert.deepEqual(months.map((m) => [m.month.getMonth(), m.rows.length, m.inUSD, m.outUSD]), [[11, 4, 150, 200], [10, 0, 0, 0], [9, 1, 3000, 0]]);
    assert.deepEqual(groupByMonth([], 4), []);
});
