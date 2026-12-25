import { bankAccountNumber } from "./payoutMethods.ts";
import { isAdult } from "./registration.ts";

/** Saved as profiles.kyc_data. Every key is also a column of profiles, so do not add others. */
export const EMPTY_KYC = {
    full_name: "", dob: "", gender: "", tax_id: "",
    address: "", city: "", country: "Malaysia", phone: "", nationality_match: null as boolean | null,
    account_purpose: "", employment_status: "", industry: "", source_of_wealth: [] as string[], total_wealth: "", annual_income: "", yearly_deposit: "",
    id_type: "",
    bank_name: "", account_number: "", bank_account_holder: "",
    accuracy_confirmed: false, risk_acknowledged: false, is_not_pep: false,
};
export type KycForm = typeof EMPTY_KYC;
export type KycDocument = "front" | "back" | "statement";
export type KycField = keyof KycForm | KycDocument;

export const NO_BACK = "Passport";
export const KYC_FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const MAX_KYC_FILE_MB = 10;

/** What each of the five steps still needs, in the order shown. */
export function kycNeeded(form: KycForm, has: Record<KycDocument, boolean>, today = new Date()): KycField[][] {
    const need = (checks: [KycField, unknown][]) => checks.filter(([, ok]) => !ok).map(([field]) => field);
    const filled = (...fields: (keyof KycForm)[]) => fields.map((field): [KycField, unknown] => [field, String(form[field] ?? "").trim()]);
    return [
        need([...filled("full_name"), ["dob", isAdult(form.dob, today)], ...filled("gender")]),
        need([...filled("address", "city", "country"), ["phone", /^\+?\d{7,15}$/.test(form.phone.replace(/[\s()-]/g, ""))], ["nationality_match", form.nationality_match !== null]]),
        need([...filled("account_purpose", "employment_status", "industry"), ["source_of_wealth", form.source_of_wealth.length], ...filled("total_wealth", "annual_income", "yearly_deposit")]),
        need([...filled("id_type"), ["front", has.front], ["back", has.back || form.id_type === NO_BACK]]),
        need([...filled("bank_name"), ["account_number", bankAccountNumber(form.account_number)], ...filled("bank_account_holder"), ["statement", has.statement],
            ["accuracy_confirmed", form.accuracy_confirmed], ["risk_acknowledged", form.risk_acknowledged], ["is_not_pep", form.is_not_pep]]),
    ];
}
