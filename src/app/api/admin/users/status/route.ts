import { NextResponse } from 'next/server';
import { isAdminAuthFailure, requireAdmin } from '@/lib/adminAuth';
import { sendAccountStatusEmail } from '@/lib/email';

export async function POST(req: Request) {
    try {
        const admin = await requireAdmin(req);
        if (isAdminAuthFailure(admin)) {
            return NextResponse.json({ error: admin.error }, { status: admin.status });
        }

        const { userId, isDeactivated } = await req.json();
        if (typeof userId !== 'string' || !userId || typeof isDeactivated !== 'boolean') {
            return NextResponse.json({ error: 'A user ID and status are required' }, { status: 400 });
        }
        if (userId === admin.userId) {
            return NextResponse.json({ error: 'You cannot suspend your own account' }, { status: 400 });
        }

        // KYC status is left alone; reactivating also brings an archived client back.
        const { data: target, error: profileError } = await admin.service
            .from('profiles')
            .update(isDeactivated ? { is_deactivated: true } : { is_deactivated: false, archived_at: null })
            .eq('id', userId)
            .select('email, full_name')
            .maybeSingle();
        if (profileError) throw profileError;
        if (!target) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        // 876000h = 100 years
        const { error: authError } = await admin.service.auth.admin.updateUserById(userId, {
            ban_duration: isDeactivated ? '876000h' : 'none',
        });
        if (authError) throw authError;

        const { error: auditError } = await admin.service.from('transactions').insert({
            user_id: userId,
            type: 'Audit',
            amount: 0,
            status: 'Approved',
            ref_id: `${isDeactivated ? 'BAN' : 'UNB'}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
            metadata: {
                is_audit: true,
                action: isDeactivated ? 'User Deactivated' : 'User Reactivated',
                description: `Admin ${isDeactivated ? 'deactivated' : 'reactivated'} user ${userId}`,
                processed_by_name: admin.fullName ?? 'Admin',
                processed_by_id: admin.userId,
            },
        });
        if (auditError) console.error('Audit log failed:', auditError);

        // Notify user of suspension or reactivation
        if (target.email) {
            sendAccountStatusEmail(target.email, target.full_name || target.email, isDeactivated)
                .catch(e => console.error('Email Error:', e));
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Toggle status error:', error);
        return NextResponse.json({ error: 'Could not update this user' }, { status: 500 });
    }
}
