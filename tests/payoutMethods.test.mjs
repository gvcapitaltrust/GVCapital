import test from "node:test";
import assert from "node:assert/strict";
import { bankAccountNumber, payoutMethods } from "../src/lib/payoutMethods.ts";

const user = { bank_name: "Maybank", account_number: "112233445566", bank_account_holder: "Me" };
const usdt = { id: "u", type: "USDT", usdt_address: "T1" }, bank = { id: "b", type: "BANK", bank_name: "CIMB Bank", account_number: "7000000000" };
const mains = (...args) => payoutMethods(...args).filter((m) => m.main).map((m) => m.id);

test("there is always exactly one main account, shown first", () => {
    assert.deepEqual(mains(user, []), ["KYC_BANK"]);
    assert.deepEqual(mains(user, [usdt, bank]), ["KYC_BANK"]);
    assert.deepEqual(mains(user, [usdt, { ...bank, is_default: true }]), ["b"]);
    assert.deepEqual(mains(user, [{ ...usdt, is_default: true }, { ...bank, is_default: true }]), ["u"]);
    assert.deepEqual(mains({}, [usdt, bank]), ["u"]);
    assert.deepEqual(payoutMethods({}, []), []);
    assert.equal(payoutMethods(user, [usdt, { ...bank, is_default: true }])[0].id, "b");
});

test("bank account numbers", () => {
    assert.equal(bankAccountNumber(" 1122-3344 5566 "), "112233445566");
    for (const bad of ["", "abc", "123456", "11223344556x", "1".repeat(21)]) assert.equal(bankAccountNumber(bad), null, bad);
});
