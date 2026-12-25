import { NextResponse } from 'next/server';
import { isAdminAuthFailure, requireAdmin } from '@/lib/adminAuth';
import { readReferenceRate } from '@/lib/marketRate';

/** Bank Negara's USD to MYR reference rate, for staff to compare with. No price or payment uses it. */
export async function GET(req: Request) {
    const admin = await requireAdmin(req);
    if (isAdminAuthFailure(admin)) return NextResponse.json({ error: admin.error }, { status: admin.status });

    try {
        const month = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 7); // Malaysian time
        const rate = await readReferenceRate(async (path) => {
            const res = await fetch(`https://api.bnm.gov.my/public/${path}`, {
                headers: { Accept: 'application/vnd.BNM.API.v1+json' },
                signal: AbortSignal.timeout(8000),
                next: { revalidate: 600 },
            });
            if (res.status === 404) return null;
            if (!res.ok) throw new Error(`BNM answered ${res.status}`);
            return res.json();
        }, month);
        if (rate) return NextResponse.json(rate);
    } catch (error) {
        console.error('[REFERENCE RATE]', error);
    }
    return NextResponse.json({ error: 'Reference rate not available' }, { status: 502 });
}
