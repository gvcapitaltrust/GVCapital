import test from "node:test";
import assert from "node:assert/strict";
import { changesBetween, dateHistoryOf, dateWarnings } from "../src/lib/txDates.ts";

const on = (day) => `2026-12-${day}T08:00:00Z`;

test("only a date that really moved counts as a change", () => {
    assert.deepEqual(changesBetween({ created_at: on("01"), approved_at: undefined }, { created_at: "2026-12-01T08:00:00+00:00", approved_at: null, released_at: on("03") }),
        [{ field: "released_at", label: "Paid", from: null, to: on("03") }]);
});

test("future dates and steps out of order are pointed out, a separate transfer day is not", () => {
    const now = new Date(on("10"));
    assert.deepEqual(dateWarnings({ created_at: on("05"), transfer_date: on("03"), approved_at: on("04"), completed_at: on("12") }, now),
        ["Completed is in the future.", "Approved is before Submitted."]);
    assert.deepEqual(dateWarnings({ created_at: on("05"), transfer_date: on("04"), approved_at: on("06") }, now), []);
});

test("each correction shows what it changed, newest first", () => {
    const tx = { created_at: on("03"), metadata: { approved_at: on("08"), date_history: [
        { at: on("09"), by: "a", created_at: on("01"), approved_at: on("07") },
        { at: on("10"), by: "b", created_at: on("03"), approved_at: on("07") },
    ] } };
    assert.deepEqual(dateHistoryOf(tx).map((r) => [r.by, r.changes.map((c) => [c.label, c.from, c.to])]),
        [["b", [["Approved", on("07"), on("08")]]], ["a", [["Submitted", on("01"), on("03")]]]]);
});
