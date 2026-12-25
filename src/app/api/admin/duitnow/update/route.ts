/**
 * POST /api/admin/duitnow/update
 * Body: { id, bankName, accountName, accountNumber, qrPath, confirmCode, changeReason }
 *
 * Staff only. Changes a saved bank account, or adds one when there is no id,
 * and records who did it. The first account is used at once; for the others
 * staff choose with /use.
 * Without a new QR code the old one is taken away: left beside a new account it
 * would send client deposits to the old one.
 */

import { NextResponse } from "next/server";
import { requireAdmin, isAdminAuthFailure, getClientIp } from "@/lib/adminAuth";
import { accountLine, isQrPath, readDuitNowQr } from "@/lib/duitnow";
import { bankAccountNumber } from "@/lib/payoutMethods";
import { decodeQrFromBytes } from "@/lib/qrDecode";

export const runtime = "nodejs";

export async function POST(req: Request) {
    try {
        const auth = await requireAdmin(req);
        if (isAdminAuthFailure(auth)) return NextResponse.json({ error: auth.error }, { status: auth.status });
        const refuse = (error: string) => NextResponse.json({ error }, { status: 400 });

        const body = await req.json().catch(() => null);
        const text = (key: string, max: number) => String(body?.[key] ?? "").trim().slice(0, max);
        const bank_name = text("bankName", 100);
        const account_name = text("accountName", 150);
        const address = bankAccountNumber(text("accountNumber", 40));
        const qr_path = text("qrPath", 60) || null;
        if (!bank_name || !account_name || !address) return refuse("Please fill in the bank, account name and account number.");
        if (text("confirmCode", 6) !== address.slice(-6)) return refuse("The last 6 digits do not match the account number.");

        if (qr_path) {
            // Never trust the browser's word for what the image holds.
            const image = isQrPath(qr_path) ? await auth.service.storage.from("wallet-qr").download(qr_path) : null;
            const decoded = image?.data ? await decodeQrFromBytes(Buffer.from(await image.data.arrayBuffer())) : null;
            if (!decoded?.ok || "error" in readDuitNowQr(decoded.text)) return refuse("The QR code could not be read. Please upload it again.");
        }

        const table = () => auth.service.from("wallet_addresses");
        const { data: accounts, error: readError } = await table().select("id, bank_name, account_name, address, qr_path, is_active").eq("network", "duitnow");
        if (readError) throw readError;
        const id = text("id", 40);
        const old = accounts.find((a) => a.id === id);
        if (id && !old) return refuse("This account is no longer saved. Please refresh the page.");
        const values = { bank_name, account_name, address, qr_path, updated_by: auth.userId, updated_by_email: auth.email };
        const { data: saved, error } = await (old
            ? table().update(values).eq("id", old.id)
            : table().insert({ ...values, network: "duitnow", label: "DuitNow Transfer", is_active: !accounts.some((a) => a.is_active) })
        ).select("id, is_active").single();
        if (error?.code === "23505") return refuse("This account is already saved.");
        if (error) throw error;

        // The account row already names who changed it, so a failure here is only logged.
        const { error: auditError } = await auth.service.from("wallet_address_audit").insert({
            wallet_id: saved.id,
            network: "duitnow",
            action: old ? "changed" : saved.is_active ? "used" : "added",
            old_address: old && accountLine(old),
            new_address: accountLine({ bank_name, account_name, address }),
            old_qr_path: old?.qr_path ?? null,
            new_qr_path: qr_path,
            changed_by: auth.userId,
            changed_by_email: auth.email,
            changed_by_name: auth.fullName,
            change_reason: text("changeReason", 500) || null,
            ip_address: getClientIp(req),
            user_agent: req.headers.get("user-agent"),
        });
        if (auditError) console.error("[duitnow update] audit:", auditError);
        return NextResponse.json({ active: saved.is_active });
    } catch (err) {
        console.error("[duitnow update]", err);
        return NextResponse.json({ error: "The account was not saved. Please try again." }, { status: 500 });
    }
}
