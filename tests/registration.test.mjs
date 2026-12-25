import test from "node:test";
import assert from "node:assert/strict";
import { isAdult, stillNeeded } from "../src/lib/registration.ts";

const today = new Date(2026, 11, 25);

test("only clients aged 18 and above may register", () => {
    assert.equal(isAdult("2008-12-25", today), true);
    assert.equal(isAdult("2008-12-26", today), false);
    assert.equal(isAdult("2027-01-01", today), false);
    assert.equal(isAdult("0199-03-14", today), false); // a year still being typed
    assert.equal(isAdult("", today), false);
    assert.equal(isAdult("2008-02-29", new Date(2026, 1, 28)), false);
    assert.equal(isAdult("2008-02-29", new Date(2026, 2, 1)), true);
});

test("each part lists what is missing", () => {
    const full = { fullName: "Tan Mei", gender: "Female", dob: "1990-03-14", referralFound: true, email: "a@b.my", password: "12345678", confirm: "12345678", pin: "012345", agreed: true };
    assert.deepEqual(stillNeeded(full, today), [[], [], []]);
    assert.deepEqual(stillNeeded({ ...full, fullName: " ", referralFound: false, email: "a@b", password: "1234567", confirm: "1234567", pin: "12345", agreed: false }, today),
        [["fullName", "referral"], ["email", "password"], ["pin", "agreement"]]);
    assert.deepEqual(stillNeeded({ ...full, confirm: "" , password: "" }, today)[1], ["password", "confirm"]);
});
