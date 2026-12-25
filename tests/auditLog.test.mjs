import test from "node:test";
import assert from "node:assert/strict";
import { auditEntries } from "../src/lib/auditLog.ts";
import { auditLabel } from "../src/lib/auditLabel.ts";

const tx = (type, status, metadata = {}, usd = 500, created_at = "2026-12-01T00:00:00Z") =>
    ({ id: "t1", user_id: "c", type, status, created_at, ref_id: "R1", original_currency_amount: usd, metadata, profiles: { email: "a@x.test", full_name: "Aisha" } });
const run = (...txs) => auditEntries(txs, [], new Map(), 4);
const brief = (e) => [e.action, e.staff, e.at.slice(8, 10), e.flow, e.submittedTime];

test("an entry carries the staff time, not the client's", () => {
    assert.deepEqual(run(tx("Deposit", "Approved", { processed_by_name: "Mei", approved_at: "2026-12-03T00:00:00Z" })).map(brief), [["Deposit Approved", "Mei", "03", "in", false]]);
    assert.deepEqual(run(tx("Deposit", "Approved", { processed_by_name: "Mei" })).map(brief), [["Deposit Approved", "Mei", "01", "in", true]]);
    assert.equal(run(tx("Dividend", "Approved"))[0].staff, null);
    assert.deepEqual(run(tx("Deposit", "Approved", { description: "Automated deposit (RM 100)" })).map(brief), [["Deposit Approved", "System", "01", "in", false]]);
});

test("a paid withdrawal shows who approved and who paid; only the payment moves money", () => {
    const m = { processed_by_name: "Mei", approved_at: "2026-12-02T00:00:00Z", released_by_name: "Ravi", released_at: "2026-12-04T00:00:00Z" };
    const paid = run(tx("Withdrawal", "Completed", m));
    assert.deepEqual(paid.map(brief), [["Withdrawal Released", "Ravi", "04", "out", false], ["Withdrawal Accepted", "Mei", "02", "none", false]]);
    assert.deepEqual(paid.map((e) => e.current), [true, false]);
    assert.equal(new Set(paid.map((e) => e.id)).size, 2);
    assert.deepEqual(run(tx("Withdrawal", "Pending Release", m)).map((e) => [e.action, e.current]), [["Withdrawal Accepted", true]]);
});

test("rejections are listed, with the reason", () => {
    const now = { processed_by_name: "Ravi", reason: "No receipt", rejected_at: "2026-12-05T00:00:00Z" };
    const [d] = run(tx("Deposit", "Rejected", now));
    assert.deepEqual([...brief(d), d.reason, d.rejected, d.current], ["Deposit Rejected", "Ravi", "05", "none", false, "No receipt", true, false]);
    const both = run(tx("Withdrawal", "Rejected", { ...now, approved_at: "2026-12-02T00:00:00Z", approved_by_name: "Mei" }));
    assert.deepEqual(both.map(brief), [["Withdrawal Rejected", "Ravi", "05", "none", false], ["Withdrawal Accepted", "Mei", "02", "none", false]]);
    // The approver's name was overwritten: say nobody rather than the wrong person.
    assert.equal(run(tx("Withdrawal", "Rejected", { ...now, approved_at: "2026-12-02T00:00:00Z" }))[1].staff, null);
    // Old rejections saved their time as approved_at.
    assert.deepEqual(run(tx("Withdrawal", "Rejected", { processed_by_name: "Ravi", approved_at: "2026-12-06T00:00:00Z" })).map(brief), [["Withdrawal Rejected", "Ravi", "06", "none", false]]);
});

test("pending requests are not staff actions; adjustments, dividends and account changes are", () => {
    assert.deepEqual(run(tx("Deposit", "Pending"), tx("Withdrawal", "Pending")), []);
    const adjust = { is_adjustment: true, processed_by_name: "Mei" };
    const groups = (t) => run(t).map((e) => [e.group, e.action, e.flow]);
    assert.deepEqual(groups(tx("Withdrawal", "Approved", { ...adjust, adjustment_category: "Capital" }, -50)), [["account", "Adjustment (Capital)", "out"]]);
    assert.deepEqual(groups(tx("Dividend", "Approved", { ...adjust, adjustment_category: "Dividend" }, 50)), [["dividend", "Dividend Received", "in"]]);
    const [a] = run(tx("Audit", "Approved", { action: "User Archived", description: "Admin x archived user 123" }));
    assert.deepEqual([a.group, a.amount, a.reason], ["account", 0, ""]);
    const [k] = auditEntries([], [{ id: "k", user_id: "c", user_email: "a@x.test", admin_username: "Ravi", action_taken: "KYC Rejected", rejection_reason: "Blurred", created_at: "2026-12-01T00:00:00Z" }], new Map([["c", { full_name: "Aisha" }]]), 4);
    assert.deepEqual([k.group, k.client, k.rejected, k.reason], ["kyc", "Aisha", true, "Blurred"]);
});

test("every action has a label in both languages", () => {
    for (const action of ["Deposit Rejected", "Withdrawal Rejected", "Withdrawal Accepted", "Withdrawal Released", "KYC Verified", "User Archived"])
        assert.notEqual(auditLabel(action, "zh"), action);
});
