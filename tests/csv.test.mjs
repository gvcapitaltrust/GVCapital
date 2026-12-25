import test from "node:test";
import assert from "node:assert/strict";
import { csvOf } from "../src/lib/csv.ts";

test("a client's name cannot run as a formula or break the columns", () => {
    const csv = csvOf([["Client", "Debit"], ['=HYPERLINK("http://x")', 12.5], [" @SUM(A1)", 0], ['陈"大"文, KL', -3]]);
    assert.equal(csv, '\uFEFF"Client","Debit"\r\n"\'=HYPERLINK(""http://x"")",12.50\r\n"\' @SUM(A1)",0.00\r\n"陈""大""文, KL",-3.00');
});
