import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { decodeQrFromBytes } from "../src/lib/qrDecode.ts";
import { WALLET_NETWORKS, isAddressFor, isQrPathFor, walletQrUrl, buildQrStoragePath } from "../src/lib/walletAddresses.ts";

const seed = readFileSync(new URL("../supabase_wallet_addresses_migration.sql", import.meta.url), "utf8");
const seeded = Object.fromEntries([...seed.matchAll(/\('(\w+)',\s+'([^']{20,})'/g)].map((m) => [m[1], m[2]]));

test("a QR code is only shown for the wallet it holds", async () => {
    for (const network of WALLET_NETWORKS) {
        const url = walletQrUrl({ address: seeded[network], qr_path: null }, network, "x");
        const file = new URL(`../public${url}`, import.meta.url);
        assert.ok(existsSync(file));
        assert.equal((await decodeQrFromBytes(readFileSync(file))).text.trim(), seeded[network]);
        assert.equal(walletQrUrl({ address: "another", qr_path: null }, network, "x"), null, "the old image must not stay with a new address");
        assert.equal(walletQrUrl(undefined, network, "x"), null);
        assert.ok(isAddressFor(network, seeded[network]));
    }
    assert.equal(walletQrUrl({ address: "a", qr_path: "tron/1.png" }, "tron", "https://s"), "https://s/storage/v1/object/public/wallet-qr/tron/1.png");
});

test("an address from another network or cut short is refused", () => {
    assert.equal(isAddressFor("tron", seeded.bep20), false);
    assert.equal(isAddressFor("erc20", seeded.tron), false);
    assert.equal(isAddressFor("sol", seeded.bep20), false);
    assert.equal(isAddressFor("tron", seeded.tron.slice(0, -1)), false);
    assert.equal(isAddressFor("bep20", `${seeded.bep20}a`), false);
});

test("a QR upload belongs to its own network", () => {
    assert.ok(isQrPathFor("tron", buildQrStoragePath("tron")));
    assert.equal(isQrPathFor("tron", buildQrStoragePath("sol")), false);
    assert.equal(isQrPathFor("tron", "tron/../sol/1.png"), false);
});
