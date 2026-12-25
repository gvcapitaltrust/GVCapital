import test from "node:test";
import assert from "node:assert/strict";
import { addMonths, balanceAt, computeLedger, monthlyEarnings, monthlyFlows, quoteWithdrawal, statementFor } from "../src/lib/ledger.ts";
import { TIERS, yearlyBonusFor } from "../src/lib/tierUtils.ts";

const tx = (type, usd, date, extra = {}) => ({
    type, status: "Approved", amount: usd, original_currency_amount: usd,
    created_at: `${date}T00:00:00Z`, metadata: {}, ...extra,
});
const at = (d) => new Date(`${d}T00:00:00Z`);
const day = (d) => d?.toISOString().slice(0, 10) ?? null;

test("May, June and July deposits all unlock 6 months after July", () => {
    const txs = [tx("Deposit", 1000, "2026-05-10"), tx("Deposit", 1000, "2026-06-10"), tx("Deposit", 1000, "2026-07-10")];
    const before = computeLedger(txs, 3000, 4, at("2026-12-20")); // May's own 6 months are over
    assert.equal(before.lockedCapitalUSD, 3000);
    assert.equal(before.matureCapitalUSD, 0);
    assert.equal(day(before.unlockDate), "2027-01-10");
    const after = computeLedger(txs, 3000, 4, at("2027-01-10"));
    assert.equal(after.lockedCapitalUSD, 0);
    assert.equal(after.matureCapitalUSD, 3000);
});

test("VVIP keeps 12 months; pending and rejected deposits do not extend the lock", () => {
    const txs = [
        tx("Deposit", 10000, "2026-07-10"),
        tx("Deposit", 500, "2026-09-10", { status: "Pending" }),
        tx("Deposit", 500, "2026-10-10", { status: "Rejected" }),
    ];
    assert.equal(day(computeLedger(txs, 10000, 4, at("2026-12-01")).unlockDate), "2027-07-10");
});

const long = { metadata: { lock_in_months: 12 } };
const unlock = (txs, balance, now) => day(computeLedger(txs, balance, 4, at(now)).unlockDate);

test("Platinum: 6 months, or 12 when the client chose it", () => {
    assert.equal(unlock([tx("Deposit", 6000, "2026-07-10")], 6000, "2026-08-01"), "2027-01-10");
    assert.equal(unlock([tx("Deposit", 6000, "2026-07-10", long)], 6000, "2026-08-01"), "2027-07-10");
    assert.equal(unlock([tx("Deposit", 4000, "2026-07-10", long)], 4000, "2026-08-01"), "2027-01-10"); // not Platinum
    assert.equal(unlock([tx("Deposit", 6000, "2026-07-10"), tx("Deposit", 500, "2026-08-10", { ...long, status: "Pending" })], 6000, "2026-09-01"), "2027-01-10");
});

test("a new deposit cannot shorten a running 12-month lock-in", () => {
    const first = tx("Deposit", 6000, "2025-07-10", long);
    assert.equal(unlock([first, tx("Deposit", 100, "2025-08-10")], 6100, "2025-09-01"), "2026-08-10");
    // It ended on 10 Jul 2026, so the client may choose again.
    assert.equal(unlock([first, tx("Deposit", 100, "2026-07-10")], 6100, "2026-08-01"), "2027-01-10");
    // Withdrawing the principal ends it, unless the withdrawal was rejected. A staff correction does not.
    const back = tx("Deposit", 5000, "2025-09-10");
    const out = (status, metadata = { withdrawal_source: "Capital" }) => tx("Withdrawal", 6000, "2025-08-10", { status, metadata });
    assert.equal(unlock([first, out("Completed"), back], 5000, "2025-10-01"), "2026-03-10");
    assert.equal(unlock([first, out("Rejected"), back], 5000, "2025-10-01"), "2026-09-10");
    assert.equal(unlock([first, out("Approved", { adjustment_category: "Capital", adjustment_type: "Decrease" }), back], 5000, "2025-10-01"), "2026-09-10");
});

test("the Platinum bonus needs 12 months; VVIP always has it", () => {
    const [, gold, platinum, vvip] = TIERS;
    assert.deepEqual([[gold, 6], [platinum, 6], [platinum, 12], [vvip, 12]].map(([plan, months]) => yearlyBonusFor(plan, months)), [0, 0, 0.05, 0.06]);
});

test("month ends are clamped", () => assert.equal(day(addMonths(at("2026-08-31"), 6)), "2027-02-28"));

test("capital withdrawals and decreases leave dividends alone", () => {
    const txs = [
        tx("Dividend", 100, "2026-01-01"),
        tx("Withdrawal", 50, "2026-01-02", { status: "Pending", metadata: { withdrawal_source: "Capital" } }),
        tx("Withdrawal", -100, "2026-01-03", { metadata: { adjustment_category: "Capital", adjustment_type: "Decrease" } }),
        tx("Withdrawal", 30, "2026-01-04", { status: "Completed", metadata: { withdrawal_source: "Dividends" } }),
        tx("Withdrawal", 40, "2026-01-05", { status: "Rejected", metadata: { withdrawal_source: "Dividends" } }),
    ];
    assert.equal(computeLedger(txs, 0, 4).profitUSD, 70);
});

test("withdrawal quotes", () => {
    const free = { profitUSD: 100, balanceUSD: 10000, isLocked: false };
    assert.deepEqual(quoteWithdrawal(6000, "Capital", free), { ok: true, penaltyUSD: 0, payoutUSD: 6000 });
    const locked = { ...free, isLocked: true };
    assert.deepEqual(quoteWithdrawal(10000, "Capital", locked), { ok: true, penaltyUSD: 4000, payoutUSD: 6000 });
    assert.equal(quoteWithdrawal(6000, "Capital", locked).reason, "LOCKED_PARTIAL");
    assert.equal(quoteWithdrawal(100.01, "Dividends", locked).reason, "INSUFFICIENT");
    assert.equal(quoteWithdrawal(NaN, "Dividends", free).reason, "AMOUNT_INVALID");
});

test("a past month closes on that month's balance, not today's", () => {
    const txs = [
        tx("Deposit", 1000, "2026-05-10"),
        tx("Dividend", 30, "2026-05-31"),
        tx("Deposit", 500, "2026-06-10"),
        tx("Withdrawal", 200, "2026-07-10", { status: "Completed", metadata: { withdrawal_source: "Capital" } }),
    ];
    assert.equal(balanceAt(txs, 1300, 4, at("2026-04-30")), 0);
    assert.equal(balanceAt(txs, 1300, 4, at("2026-06-01")), 1030);
    assert.equal(balanceAt(txs, 1300, 4, at("2026-07-01")), 1530);
    assert.equal(balanceAt(txs, 1300, 4, at("2026-08-01")), 1330);
});

test("statement lines add up, and rejected or pending rows stay out", () => {
    const txs = [
        tx("Deposit", 1000, "2026-05-10"),
        tx("Deposit", 700, "2026-06-05", { status: "Rejected" }),
        tx("Deposit", 900, "2026-06-06", { status: "Pending" }),
        tx("Dividend", 30, "2026-06-20"),
        tx("Withdrawal", 1000, "2026-06-25", {
            status: "Completed", metadata: { withdrawal_source: "Capital", penalty_amount_usd: 400, final_payout_usd: 600 },
        }),
    ];
    const s = statementFor(txs, 0, 4, at("2026-06-01"), at("2026-06-30"));
    assert.equal(s.rows.length, 2);
    assert.deepEqual(
        [s.openingUSD, s.depositsUSD, s.earningsUSD, s.withdrawalsUSD, s.penaltiesUSD, s.otherUSD, s.closingUSD],
        [1000, 0, 30, 600, 400, 0, 30]
    );
});

test("earnings per month: only paid dividends and bonuses, this month last", () => {
    const txs = [
        tx("Dividend", 30, "2026-05-15"), tx("Bonus", 5, "2026-05-16"), tx("Deposit", 900, "2026-05-17"),
        tx("Dividend", 99, "2026-07-02", { status: "Pending" }), tx("Dividend", 40, "2026-07-03"),
    ];
    assert.deepEqual(monthlyEarnings(txs, 4, 3, new Date(2026, 6, 20)).map((m) => m.usd), [35, 0, 40]);
});

test("monthly flows count approved deposits and what clients received", () => {
    const deposits = [
        tx("Deposit", 1000, "2026-06-10"),
        tx("Deposit", 500, "2026-07-10"),
        tx("Deposit", 700, "2026-07-11", { status: "Pending" }),
        tx("Deposit", 900, "2026-07-12", { status: "Rejected" }),
    ];
    const withdrawals = [
        tx("Withdrawal", 1000, "2026-07-10", { status: "Completed", metadata: { penalty_amount_usd: 400, final_payout_usd: 600 } }),
        tx("Withdrawal", 50, "2026-07-11", { status: "Pending Release" }),
    ];
    const flows = monthlyFlows(deposits, withdrawals, 4, 3, new Date(2026, 6, 20));
    assert.deepEqual(flows.map((m) => [m.deposits, m.withdrawals]), [[0, 0], [1000, 0], [500, 600]]);
});
