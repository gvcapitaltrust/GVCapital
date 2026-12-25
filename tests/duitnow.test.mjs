import test from "node:test";
import assert from "node:assert/strict";
import { isQrPath, newQrPath, readDuitNowQr } from "../src/lib/duitnow.ts";

const field = (id, value) => id + String(value.length).padStart(2, "0") + value;
const qr = ({ aid = "A0000006150001", kind = "11", name = "SAMPLE HOLDINGS" } = {}) =>
    field("00", "01") + field("01", kind) + field("26", field("00", aid) + field("01", "588734") + field("02", "123456")) +
    field("52", "0000") + field("53", "458") + field("58", "MY") + field("59", name) + field("60", "KL") + "6304ABCD";

test("only a fixed DuitNow QR code is accepted, and its account name is shown", () => {
    assert.deepEqual(readDuitNowQr(qr()), { name: "SAMPLE HOLDINGS" });
    assert.deepEqual(readDuitNowQr(qr({ kind: "12" })), { error: "single-use" });
    assert.deepEqual(readDuitNowQr(qr({ aid: "A000000677010111" })), { error: "not-duitnow" }, "another country's scheme");
    for (const other of ["", "https://example.com", "TQonQePMsP5yWAdDKJKFpt7NciiSAN8Bc2", qr().slice(0, -3), "00", "0002"])
        assert.deepEqual(readDuitNowQr(other), { error: "not-duitnow" }, other);
});

test("a saved QR code can only come from our own upload", () => {
    assert.ok(isQrPath(newQrPath()));
    for (const bad of ["tron/1.png", "duitnow/../tron/1.png", "duitnow/1.svg", ""]) assert.equal(isQrPath(bad), false, bad);
});
