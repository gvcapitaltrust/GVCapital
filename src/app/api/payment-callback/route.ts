import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { getServiceClient } from '@/lib/adminAuth';
import { sendDepositApprovedEmail } from '@/lib/email';

function verifySignature(rawBody: string, headers: Headers, payload: any): boolean {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret) return false;

    // 1. Header HMAC: providers like Billplz send x-signature = HMAC-SHA256(raw body, secret)
    const headerSig = headers.get('x-signature') || headers.get('x-billplz-signature');
    if (headerSig) {
        const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
        try {
            const a = Buffer.from(headerSig, 'hex');
            const b = Buffer.from(expected, 'hex');
            if (a.length === b.length && timingSafeEqual(a, b)) return true;
        } catch {
            // fall through
        }
    }

    // 2. Inline secret: ToyyibPay-style includes the secret as a payload field
    const inlineSecret = payload?.userSecretKey || payload?.secret_key || payload?.webhook_secret;
    if (inlineSecret && typeof inlineSecret === 'string') {
        const a = Buffer.from(inlineSecret);
        const b = Buffer.from(secret);
        if (a.length === b.length && timingSafeEqual(a, b)) return true;
    }

    return false;
}

export async function POST(request: Request) {
    try {
        if (!process.env.PAYMENT_WEBHOOK_SECRET) {
            console.error('Payment Callback: PAYMENT_WEBHOOK_SECRET is not configured.');
            return NextResponse.json(
                { success: false, message: 'Payment webhook not configured' },
                { status: 503 }
            );
        }

        const rawBody = await request.text();
        const contentType = request.headers.get('content-type') || '';

        let payload: any;
        if (contentType.includes('application/json')) {
            payload = rawBody ? JSON.parse(rawBody) : {};
        } else {
            payload = Object.fromEntries(new URLSearchParams(rawBody).entries());
        }

        if (!verifySignature(rawBody, request.headers, payload)) {
            console.warn('Payment Callback: Signature verification failed.');
            return NextResponse.json({ success: false, message: 'Invalid signature' }, { status: 401 });
        }

        // ToyyibPay / Billplz style fields
        const status = payload.status || payload.state || payload.billpaymentStatus;
        const amount_myr = parseFloat(payload.amount || payload.billAmount || payload.paid_amount);
        const userId = payload.order_id || payload.billExternalReferenceNo || payload.msg;
        const refId = payload.refno || payload.billpaymentSettlementRefNo || payload.transaction_id;

        console.log('Payment Callback Received:', { status, amount_myr, userId, refId });

        if (status === 'Success' || status === '1' || status === 'paid') {
            if (!userId) {
                return NextResponse.json({ success: false, message: 'Missing User ID' }, { status: 400 });
            }
            if (!Number.isFinite(amount_myr) || amount_myr <= 0) {
                return NextResponse.json({ success: false, message: 'Invalid amount' }, { status: 400 });
            }

            if (!refId) {
                // Without a reference a repeated callback would be credited twice.
                return NextResponse.json({ success: false, message: 'Missing payment reference' }, { status: 400 });
            }

            const service = getServiceClient();
            if (!service) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');

            // Credits the client and records the deposit in one step, once per reference
            const { data: credit, error } = await service.rpc('gateway_credit_deposit', {
                p_user_id: userId,
                p_amount_myr: amount_myr,
                p_ref: String(refId),
            });
            if (error) throw error;

            if (credit.credited) {
                const { data: profile } = await service
                    .from('profiles')
                    .select('email, full_name')
                    .eq('id', userId)
                    .maybeSingle();
                if (profile?.email) {
                    sendDepositApprovedEmail(
                        profile.email,
                        profile.full_name || profile.email,
                        Number(credit.amount_usd).toFixed(2),
                        'USD'
                    ).catch(e => console.error('Email Error:', e));
                }
            }

            return NextResponse.json({ success: true, message: 'Payment processed and credited' });
        }

        return NextResponse.json({ success: false, message: 'Payment not successful' });

    } catch (err) {
        console.error('Callback Error:', err);
        return NextResponse.json({ success: false, message: 'Payment could not be processed' }, { status: 500 });
    }
}

// Support GET for some gateways that test the URL with a GET ping
export async function GET() {
    return NextResponse.json({ status: 'Callback endpoint active' });
}
