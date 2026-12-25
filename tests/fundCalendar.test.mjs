import test from "node:test";
import assert from "node:assert/strict";
import { isWeekend, localToday, money, monthCells, monthDays, shiftMonth, signed } from "../src/lib/fundCalendar.ts";

test("every day sits under its own weekday", () => {
    for (let month = "2026-01"; month < "2029-01"; month = shiftMonth(month, 1)) {
        for (const weekends of [true, false]) {
            const cells = monthCells(month, weekends), width = weekends ? 7 : 5;
            cells.forEach((d, i) => d && assert.equal((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7, i % width, d));
            assert.deepEqual(cells.filter(Boolean), monthDays(month).filter((d) => weekends || !isWeekend(d)));
        }
    }
    assert.equal(monthDays("2028-02").length, 29);
});

test("months cross the year end and today is the local day", () => {
    assert.equal(shiftMonth("2026-12", 1), "2027-01");
    assert.equal(shiftMonth("2026-01", -1), "2025-12");
    assert.equal(localToday(new Date(2026, 0, 5, 1)), "2026-01-05");
});

test("amounts show the fund's own currency", () => {
    assert.equal(money(1234.5, "USD"), "$ 1,234.50");
    assert.equal(money(-20, "MYR"), "-MYR 20.00");
    assert.equal(signed(5, null), "+$ 5.00");
});
