import test from "node:test";
import assert from "node:assert/strict";
import { bankChoice } from "../src/lib/banks.ts";
import { EMPTY_KYC, kycNeeded } from "../src/lib/kycForm.ts";

const today = new Date(2026, 11, 25);
const none = { front: false, back: false, statement: false }, all = { front: true, back: true, statement: true };
const full = {
    full_name: "Tan Mei", dob: "1990-03-14", gender: "Female", tax_id: "", address: "1 Jalan A", city: "Ipoh", country: "Malaysia", phone: "+60 12-345 6789", nationality_match: false,
    account_purpose: "Investment", employment_status: "Student", industry: "Other", source_of_wealth: ["Salary"], total_wealth: "<$10k", annual_income: "<$10k", yearly_deposit: "<$10k",
    id_type: "ID Card", bank_name: "Maybank", account_number: "1234-5678 90", bank_account_holder: "Tan Mei", accuracy_confirmed: true, risk_acknowledged: true, is_not_pep: true,
};

test("a complete application needs nothing, and nothing is answered in advance", () => {
    assert.deepEqual(kycNeeded(full, all, today), [[], [], [], [], []]);
    const optional = ["tax_id", "country"]; // country starts as Malaysia
    const asked = kycNeeded(EMPTY_KYC, none, today).flat();
    assert.deepEqual(Object.keys(EMPTY_KYC).filter((k) => !asked.includes(k)), optional);
    assert.deepEqual(asked.filter((k) => !(k in EMPTY_KYC)), ["front", "back", "statement"]);
});

test("wrong answers are not accepted", () => {
    const steps = kycNeeded({ ...full, dob: "2010-01-01", phone: "abc", account_number: "12", address: "  " }, all, today);
    assert.deepEqual(steps, [["dob"], ["address", "phone"], [], [], ["account_number"]]);
});

test("only a passport has no back page", () => {
    const noBack = { ...all, back: false };
    assert.deepEqual(kycNeeded({ ...full, id_type: "Passport" }, noBack, today)[3], []);
    assert.deepEqual(kycNeeded(full, noBack, today)[3], ["back"]);
});

test("saved bank names, old and new, find their place in the list", () => {
    assert.deepEqual(bankChoice("Maybank (Malayan Banking)"), { bank: "Maybank", typed: "" });
    assert.deepEqual(bankChoice("Maybank (马来亚银行)"), { bank: "Maybank", typed: "" });
    assert.deepEqual(bankChoice("Bank Simpanan Nasional (BSN)"), { bank: "Bank Simpanan Nasional (BSN)", typed: "" });
    assert.deepEqual(bankChoice("其他 (Other)"), { bank: "Other", typed: "" });
    assert.deepEqual(bankChoice("Agrobank"), { bank: "Other", typed: "Agrobank" });
    assert.deepEqual(bankChoice(""), { bank: "", typed: "" });
});
