/**
 * POST /api/admin/duitnow/use
 * Body: { id }
 *
 * Staff only. Clients pay into this saved account from now on.
 */

import { NextResponse } from "next/server";
import { requireAdmin, isAdminAuthFailure, getClientIp } from "@/lib/adminAuth";

export const runtime = "nodejs";

export async function POST(req: Request) {
    try {
        const auth = await requireAdmin(req);
        if (isAdminAuthFailure(auth)) return NextResponse.json({ error: auth.error }, { status: auth.status });

        const id = String((await req.json().catch(() => null))?.id ?? "");
        const { data: found, error } = /^[0-9a-f-]{36}$/i.test(id)
            ? await auth.service.rpc("use_duitnow_account", {
                p_id: id, p_by: auth.userId, p_email: auth.email, p_name: auth.fullName,
                p_ip: getClientIp(req), p_agent: req.headers.get("user-agent"),
            })
            : { data: false, error: null };
        if (error) throw error;
        if (!found) return NextResponse.json({ error: "This account is no longer saved. Please refresh the page." }, { status: 400 });
        return NextResponse.json({ success: true });
    } catch (err) {
        console.error("[duitnow use]", err);
        return NextResponse.json({ error: "The account was not switched. Please try again." }, { status: 500 });
    }
}
