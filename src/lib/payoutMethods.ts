export interface SavedMethod {
    id: string;
    type: string;
    bank_name?: string | null;
    account_number?: string | null;
    bank_account_holder?: string | null;
    usdt_address?: string | null;
    is_default?: boolean | null;
}

export interface PayoutMethod {
    id: string;
    kind: "BANK" | "USDT";
    name: string;
    /** Account number or wallet address, in full. */
    number: string;
    holder: string;
    /** The bank account checked with the client's identity. Only staff can change it. */
    verified: boolean;
    main: boolean;
}

export const VERIFIED_BANK = "KYC_BANK";

/** Every account a client can be paid to. Exactly one is the main one: the client's choice, else the verified bank account. */
export function payoutMethods(user: { bank_name?: string | null; account_number?: string | null; bank_account_holder?: string | null }, saved: SavedMethod[]): PayoutMethod[] {
    const list: Omit<PayoutMethod, "main">[] = saved.map((m) => m.type === "BANK"
        ? { id: m.id, kind: "BANK", name: m.bank_name || "-", number: m.account_number || "", holder: m.bank_account_holder || "", verified: false }
        : { id: m.id, kind: "USDT", name: "USDT (TRC20)", number: m.usdt_address || "", holder: "", verified: false });
    if (user.bank_name && user.account_number) list.push({ id: VERIFIED_BANK, kind: "BANK", name: user.bank_name, number: String(user.account_number), holder: user.bank_account_holder || "", verified: true });
    const main = saved.find((m) => m.is_default)?.id ?? (list.find((m) => m.verified) ?? list[0])?.id;
    return list.map((m) => ({ ...m, main: m.id === main })).sort((a, b) => Number(b.main) - Number(a.main));
}

/** Digits only, or null when it cannot be a bank account number. */
export function bankAccountNumber(text: string): string | null {
    const digits = text.replace(/[\s-]/g, "");
    return /^\d{7,20}$/.test(digits) ? digits : null;
}
