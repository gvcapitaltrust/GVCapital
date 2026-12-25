import { NextResponse, NextRequest } from 'next/server';
import { getServiceClient } from '@/lib/adminAuth';

// Lists the people the signed-in user referred. The username comes from the
// session, never from the request.
export async function GET(req: NextRequest) {
    const service = getServiceClient();
    if (!service) return NextResponse.json({ error: 'Config missing' }, { status: 500 });

    const token = req.headers.get('authorization')?.replace(/^Bearer /, '');
    const { data: auth } = token ? await service.auth.getUser(token) : { data: { user: null } };
    if (!auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data: me } = await service.from('profiles').select('username').eq('id', auth.user.id).maybeSingle();
    if (!me?.username) return NextResponse.json({ success: true, referrals: [], count: 0 });

    const { data: referrals, error } = await service
        .from('profiles')
        .select('id, full_name, username, balance, balance_usd, is_verified, created_at, referred_by_username')
        .ilike('referred_by_username', me.username.trim().replace(/[\\%_]/g, '\\$&'));
    if (error) {
        console.error('Referrals error:', error);
        return NextResponse.json({ error: 'Could not load referrals' }, { status: 500 });
    }

    return NextResponse.json({ success: true, referrals, count: referrals.length });
}
