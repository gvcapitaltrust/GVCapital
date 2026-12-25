/**
 * POST /api/admin/duitnow/upload-qr — multipart form { file }
 *
 * Staff only. Stores a DuitNow QR image and answers with its key and the
 * account name inside it. Clients do not see it until staff save the account
 * through /update, which reads the stored image again.
 */

import { NextResponse } from "next/server";
import { requireAdmin, isAdminAuthFailure } from "@/lib/adminAuth";
import { newQrPath, readDuitNowQr } from "@/lib/duitnow";
import { decodeQrFromBytes } from "@/lib/qrDecode";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 1_000_000;

export async function POST(req: Request) {
    try {
        const auth = await requireAdmin(req);
        if (isAdminAuthFailure(auth)) return NextResponse.json({ error: auth.error }, { status: auth.status });

        const file = (await req.formData().catch(() => null))?.get("file");
        if (!(file instanceof File) || !file.size || file.size > MAX_FILE_BYTES || !/^image\/(png|jpe?g)$/i.test(file.type)) {
            return NextResponse.json({ error: "unreadable" }, { status: 400 });
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const decoded = await decodeQrFromBytes(bytes);
        if (!decoded.ok) return NextResponse.json({ error: "unreadable" }, { status: 400 });
        const qr = readDuitNowQr(decoded.text);
        if ("error" in qr) return NextResponse.json({ error: qr.error }, { status: 400 });

        const path = newQrPath();
        const { error } = await auth.service.storage.from("wallet-qr").upload(path, bytes, { contentType: file.type, upsert: false });
        if (error) throw error;
        return NextResponse.json({ path, name: qr.name });
    } catch (err) {
        console.error("[duitnow upload-qr]", err);
        return NextResponse.json({ error: "failed" }, { status: 500 });
    }
}
