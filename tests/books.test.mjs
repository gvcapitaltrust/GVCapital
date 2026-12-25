import test from "node:test";
import assert from "node:assert/strict";
import { balancesOf, balanceSheetOf, bookPeriods, bookUsd, clientLedgerOf, incomeOf, inPeriod, ledgerOf } from "../src/lib/books.ts";

const chart = [["1000", "Asset", "Debit"], ["1300", "Asset", "Debit"], ["2000", "Liability", "Credit"], ["4000", "Revenue", "Credit"], ["5000", "Expense", "Debit"]]
    .map(([code, type, normalBalance]) => ({ code, name: code, type, normalBalance }));
const entry = (date, debit, credit, amount) => ({ date, lines: [{ accountCode: debit, debit: amount, credit: 0 }, { accountCode: credit, debit: 0, credit: amount }] });
const entries = [
    entry("2026-11-05T00:00:00Z", "1000", "2000", 1000), // client deposit
    entry("2026-11-10T00:00:00Z", "1300", "1000", 600), // placed in a fund
    entry("2026-11-20T00:00:00Z", "1300", "4000", 80), // gain
    entry("2026-12-10T00:00:00Z", "5000", "2000", 30), // dividend
];
const december = { startDate: new Date("2026-12-01T00:00:00Z"), endDate: new Date("2026-12-25T00:00:00Z") };

test("the balance sheet is the whole position, even when one month is chosen", () => {
    const b = balanceSheetOf(chart, entries, december);
    assert.deepEqual(b.assets.map((a) => [a.account.code, a.balance]), [["1000", 400], ["1300", 680]]);
    assert.deepEqual([b.totalAssets, b.totalLiabilitiesEquity, b.earlierIncome, b.companyShare], [1080, 1080, 80, 50]);
    const november = balanceSheetOf(chart, entries, { startDate: null, endDate: new Date("2026-11-30T00:00:00Z") });
    assert.deepEqual([november.totalAssets, november.companyShare, november.earlierIncome], [1080, 80, 0]);
});

test("income counts only the chosen period", () => {
    const income = (p) => incomeOf(balancesOf(chart, entries.filter((e) => inPeriod(e, p)))).netIncome;
    assert.deepEqual([income(december), income(bookPeriods()[0])], [-30, 50]);
});

test("a minus is written in brackets, but never for a rounded zero", () => {
    assert.deepEqual([bookUsd(1234.5), bookUsd(-3), bookUsd(-0.001)], ["$ 1,234.50", "($ 3.00)", "$ 0.00"]);
});

test("the quarter starts in its first month", () => {
    const [, month, quarter, year] = bookPeriods(new Date(2026, 10, 25));
    assert.equal(inPeriod({ date: new Date(2026, 10, 25, 20) }, month), true, "entries made later the same day count");
    assert.deepEqual([month, quarter, year].map((p) => p.startDate.getMonth()), [10, 9, 0]);
});

test("a ledger account starts from the balance brought forward", () => {
    const cash = ledgerOf(chart[0], [...entries, entry("2026-12-12T00:00:00Z", "1000", "2000", 50), entry("2026-12-15T00:00:00Z", "2000", "1000", 20)], december);
    assert.deepEqual([cash.opening, cash.debit, cash.credit, cash.closing], [400, 50, 20, 430]);
    assert.deepEqual(cash.rows.map((r) => [r.change, r.balance]), [[-20, 430], [50, 450]]);
    const all = ledgerOf(chart[2], entries, bookPeriods()[0]);
    assert.deepEqual([all.opening, all.debit, all.credit, all.closing], [0, 0, 1030, 1030]);
    assert.deepEqual(ledgerOf(chart[1], entries, december), { opening: 680, debit: 0, credit: 0, closing: 680, rows: [] });
});

test("a request and its payout at the same time never show the amount due below zero", () => {
    const at = "2026-12-10T00:00:00Z";
    const due = { code: "2200", name: "Due", type: "Liability", normalBalance: "Credit" };
    const rows = ledgerOf(due, [entry(at, "2000", "2200", 100), entry(at, "2200", "1000", 100)], december).rows;
    assert.deepEqual(rows.map((r) => r.balance), [0, 100]);
});

test("a client is owed less only once a withdrawal is paid", () => {
    const on = (day) => `2026-12-${day}T00:00:00Z`;
    const mine = [entry("2026-11-05T00:00:00Z", "1000", "2000", 1000), entry(on("02"), "5000", "2100", 50), entry(on("03"), "1200", "2300", 700),
        entry(on("04"), "2000", "2200", 200), entry(on("04"), "2200", "1000", 200)];
    const owed = clientLedgerOf(mine, december);
    assert.deepEqual([owed.opening, owed.closing], [1000, 850]);
    assert.deepEqual(owed.rows.map((r) => [r.change, r.balance]), [[-200, 850], [0, 1050], [0, 1050], [50, 1050]]);
    assert.equal(owed.rows[0].entry.entry, mine[4]);
});
