/** A bank account clients can pay by DuitNow Transfer. Saved in wallet_addresses, in the rows whose network is "duitnow"; clients see only the active one. */
export interface DuitNowAccount {
    id: string;
    is_active: boolean;
    bank_name: string;
    account_name: string;
    /** Account number, digits only. */
    address: string;
    qr_path: string | null;
    updated_at: string;
    updated_by_email: string | null;
}

/** One line for records and the change history. */
export const accountLine = (a: Pick<DuitNowAccount, "bank_name" | "account_name" | "address">) => `${a.bank_name}, ${a.account_name}, ${a.address}`;

export const qrUrlOf = (a: Pick<DuitNowAccount, "qr_path">) =>
    a.qr_path ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/wallet-qr/${a.qr_path}` : null;

export const newQrPath = (now = Date.now()) => `duitnow/${now}.png`;
export const isQrPath = (path: string) => /^duitnow\/\d+\.png$/.test(path);

/** A payment QR is a list of fields: 2-digit id, 2-digit length, value. */
function fields(text: string): Map<string, string> | null {
    const found = new Map<string, string>();
    for (let i = 0; i < text.length;) {
        const length = Number(text.slice(i + 2, i + 4));
        const value = text.slice(i + 4, i + 4 + length);
        if (!/^\d{4}$/.test(text.slice(i, i + 4)) || value.length !== length) return null;
        found.set(text.slice(i, i + 2), value);
        i += 4 + length;
    }
    return found;
}

/** The account name inside a DuitNow QR code, or why it cannot be used. The name is all a person can compare: the account number is not in the code. */
export function readDuitNowQr(text: string): { name: string } | { error: "not-duitnow" | "single-use" } {
    const qr = fields(text.trim());
    const isDuitNow = qr && [...qr].some(([id, value]) => id >= "26" && id <= "51" && value.includes("A0000006150001"));
    if (!isDuitNow) return { error: "not-duitnow" };
    if (qr.get("01") === "12") return { error: "single-use" };
    return { name: qr.get("59")?.trim() || "-" };
}
