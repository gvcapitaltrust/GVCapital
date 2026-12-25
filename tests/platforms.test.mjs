import test from "node:test";
import assert from "node:assert/strict";
import { platformName, platformTotals } from "../src/lib/platforms.ts";

test("one platform typed in different ways counts once", () => {
    assert.deepEqual(platformTotals([
        { portfolio_platform_name: "MetaTrader 5", balance_usd: 100 },
        { portfolio_platform_name: " metatrader  5 ", balance_usd: 50 },
        { portfolio_platform_name: null, balance_usd: 70 },
        { portfolio_platform_name: "", balance_usd: 10 },
        { portfolio_platform_name: "cTrader", balance_usd: 500 },
    ]), [
        { name: "cTrader", principalUSD: 500, clients: 1 },
        { name: "MetaTrader 5", principalUSD: 150, clients: 2 },
        { name: "", principalUSD: 80, clients: 2 },
    ]);
});

test("a platform is saved with the spelling already in use", () => {
    assert.equal(platformName("CTRADER", ["cTrader"]), "cTrader");
    assert.equal(platformName("  New One ", []), "New One");
    assert.equal(platformName("  ", ["cTrader"]), "");
});
