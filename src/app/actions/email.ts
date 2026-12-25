"use server";

// Server actions are public web addresses: every one here checks who is calling first.
// Clients can only email themselves and the office; only admins can email a client.

import { cookies } from "next/headers";
import { getServiceClient, isAdminAuthFailure, requireAdmin } from "@/lib/adminAuth";
import { AUTH_COOKIE } from "@/lib/authUtils";
import { MASTER_ADMIN_EMAIL } from "@/lib/supabaseClient";
import {
    sendRegistrationEmails,
    sendKYCSubmissionEmail,
    sendKYCVerificationEmails,
    sendKYCRejectionEmail,
    sendDepositEmails,
    sendDepositApprovedEmail,
    sendDepositRejectedEmail,
    sendWithdrawalEmails,
    sendWithdrawalCompletedEmail,
    sendWithdrawalRejectedEmail,
    type WithdrawalBreakdown,
    sendDividendEmail,
    sendFundAccountAssignmentEmail,
    sendFundAccountRemovalEmail,
} from "@/lib/email";

async function sessionToken() {
    return (await cookies()).get(AUTH_COOKIE)?.value ?? "";
}

/** The signed-in client, read from the database and never from what the browser sends. */
async function requireClient() {
    const service = getServiceClient();
    const token = await sessionToken();
    if (!service || !token) throw new Error("Not signed in");
    const { data: { user } } = await service.auth.getUser(token);
    if (!user) throw new Error("Not signed in");
    const { data: profile } = await service
        .from("profiles")
        .select("email, full_name, username, referred_by")
        .eq("id", user.id)
        .maybeSingle();
    const email = profile?.email || user.email;
    if (!email) throw new Error("No email address on file");
    return {
        email: email as string,
        name: (profile?.full_name || email) as string,
        username: (profile?.username || "") as string,
        inviterId: (profile?.referred_by || null) as string | null,
    };
}

async function assertAdmin() {
    const admin = await requireAdmin(new Request("http://action", {
        headers: { authorization: `Bearer ${await sessionToken()}` },
    }));
    if (isAdminAuthFailure(admin)) throw new Error(admin.error);
}

async function lookupInviter(inviterId: string | null): Promise<{ email: string | null; name: string | null }> {
    const service = getServiceClient();
    if (!inviterId || !service) return { email: null, name: null };
    const { data } = await service
        .from("profiles")
        .select("email, full_name, username")
        .eq("id", inviterId)
        .maybeSingle();
    return { email: data?.email || null, name: data?.full_name || data?.username || null };
}

export async function sendRegistrationEmailsAction() {
    const me = await requireClient();
    const inviter = await lookupInviter(me.inviterId);
    await sendRegistrationEmails(MASTER_ADMIN_EMAIL, me.email, inviter.email, me.name, inviter.name, me.username);
}

export async function sendKYCSubmissionEmailAction() {
    const me = await requireClient();
    await sendKYCSubmissionEmail(MASTER_ADMIN_EMAIL, me.name, me.email, me.username);
}

export async function sendDepositEmailsAction(amountUSD: number) {
    const me = await requireClient();
    await sendDepositEmails(MASTER_ADMIN_EMAIL, me.email, me.name, String(Number(amountUSD)), "USD", me.username);
}

export async function sendWithdrawalEmailsAction(amountUSD: number, breakdown: WithdrawalBreakdown) {
    const me = await requireClient();
    await sendWithdrawalEmails(MASTER_ADMIN_EMAIL, me.email, me.name, String(Number(amountUSD)), "USD", me.username, breakdown || null);
}

export async function sendKYCVerificationEmailsAction(userEmail: string, inviterId: string | null, userName: string) {
    await assertAdmin();
    const inviter = await lookupInviter(inviterId);
    await sendKYCVerificationEmails(userEmail, inviter.email, userName, inviter.name);
}

export async function sendKYCRejectionEmailAction(userEmail: string, userName: string, reason: string) {
    await assertAdmin();
    await sendKYCRejectionEmail(userEmail, userName, reason);
}

export async function sendDepositApprovedEmailAction(userEmail: string, userName: string, amount: string, currency: string) {
    await assertAdmin();
    await sendDepositApprovedEmail(userEmail, userName, amount, currency);
}

export async function sendDepositRejectedEmailAction(userEmail: string, userName: string, amount: string, currency: string, reason: string) {
    await assertAdmin();
    await sendDepositRejectedEmail(userEmail, userName, amount, currency, reason);
}

export async function sendWithdrawalCompletedEmailAction(userEmail: string, userName: string, amount: string, currency: string, breakdown?: WithdrawalBreakdown) {
    await assertAdmin();
    await sendWithdrawalCompletedEmail(userEmail, userName, amount, currency, breakdown || null);
}

export async function sendWithdrawalRejectedEmailAction(userEmail: string, userName: string, amount: string, currency: string, reason: string, breakdown?: WithdrawalBreakdown) {
    await assertAdmin();
    await sendWithdrawalRejectedEmail(userEmail, userName, amount, currency, reason, breakdown || null);
}

export async function sendDividendEmailAction(userEmail: string, userName: string, amount: string, currency: string) {
    await assertAdmin();
    await sendDividendEmail(userEmail, userName, amount, currency);
}

export async function sendFundAccountAssignmentEmailAction(userEmail: string, userName: string, fundName: string, allocatedAmountUsd: number) {
    await assertAdmin();
    await sendFundAccountAssignmentEmail(userEmail, userName, fundName, allocatedAmountUsd);
}

export async function sendFundAccountRemovalEmailAction(userEmail: string, userName: string, fundName: string) {
    await assertAdmin();
    await sendFundAccountRemovalEmail(userEmail, userName, fundName);
}
