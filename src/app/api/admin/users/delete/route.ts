import { NextResponse } from 'next/server';
import { isAdminAuthFailure, requireAdmin } from '@/lib/adminAuth';

// Archives the client: access ends, but the money and KYC history stays.
export async function POST(req: Request) {
    try {
        const admin = await requireAdmin(req);
        if (isAdminAuthFailure(admin)) {
            return NextResponse.json({ error: admin.error }, { status: admin.status });
        }

        const { userId } = await req.json();
        if (typeof userId !== 'string' || !userId) {
            return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
        }
        if (userId === admin.userId) {
            return NextResponse.json({ error: 'You cannot archive your own account' }, { status: 400 });
        }

        const { data: archived, error: profileError } = await admin.service
            .from('profiles')
            .update({ archived_at: new Date().toISOString(), is_deactivated: true })
            .eq('id', userId)
            .select('id');
        if (profileError) throw profileError;
        if (!archived.length) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        const { error: authError } = await admin.service.auth.admin.updateUserById(userId, { ban_duration: '876000h' });
        if (authError) throw authError;

        const { error: auditError } = await admin.service.from('transactions').insert({
            user_id: userId,
            type: 'Audit',
            amount: 0,
            status: 'Approved',
            ref_id: `ARC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
            metadata: {
                is_audit: true,
                action: 'User Archived',
                description: `Admin ${admin.fullName ?? admin.email} archived user ${userId}`,
                processed_by_name: admin.fullName ?? 'Admin',
                processed_by_id: admin.userId,
            },
        });
        if (auditError) console.error('Audit log failed:', auditError);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Archive user error:', error);
        return NextResponse.json({ error: 'Could not archive this user' }, { status: 500 });
    }
}
