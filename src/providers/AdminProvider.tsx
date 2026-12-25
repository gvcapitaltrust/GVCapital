"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { useAuth } from "./AuthProvider";
import { computeLedger, txUSD, withdrawalBreakdown } from "@/lib/ledger";
import { localToday } from "@/lib/fundCalendar";
import { auditEntries, type AuditEntry } from "@/lib/auditLog";
import { fetchAll } from "@/lib/fetchAll";
import { supabase } from "@/lib/supabaseClient";
import { confirmAction, inLang, notify } from "@/components/Feedback";
import {
    sendKYCVerificationEmailsAction,
    sendKYCRejectionEmailAction,
    sendDividendEmailAction,
    sendDepositApprovedEmailAction,
    sendDepositRejectedEmailAction,
    sendWithdrawalCompletedEmailAction,
    sendWithdrawalRejectedEmailAction,
    sendFundAccountAssignmentEmailAction,
    sendFundAccountRemovalEmailAction,
} from "@/app/actions/email";

interface AdminContextType {
    users: any[];
    kycQueue: any[];
    kycDrafts: any[];
    deposits: any[];
    withdrawals: any[];
    platformStats: {
        totalBalance: number;
        totalBalanceUSD: number;
        totalProfit: number;
        totalProfitUSD: number;
        totalAssets: number;
        totalAssetsUSD: number;
        userCount: number;
        verifiedCount: number;
    };
    forexHistory: any[];
    verificationLogs: any[];
    combinedAuditLogs: AuditEntry[];
    loading: boolean;
    forexRate: number;
    forexSpread: number;
    // Fund Accounts
    fundAccounts: any[];
    fundAccountMembers: any[];
    fundAccountPerformance: any[];
    showToast: (msg: string) => void;
    refreshData: (isSilent?: boolean) => Promise<void>;
    handleApproveDeposit: (tx: any) => Promise<boolean>;
    handleRejectDeposit: (tx: any) => Promise<boolean>;
    handleApproveWithdrawal: (tx: any) => Promise<boolean>;
    handleCompleteWithdrawal: (tx: any) => Promise<boolean>;
    handleRejectWithdrawal: (tx: any, reason: string) => Promise<boolean>;
    handleAdjustBalance: (user: any, amount: number, type: "balance" | "profit", reason: string) => Promise<boolean>;
    handleApproveKyc: (userId: string) => Promise<boolean>;
    handleRejectKyc: (userId: string, reason: string) => Promise<boolean>;
    handleUpdatePortfolio: (userId: string, data: any) => Promise<boolean>;
    handleResetUserPassword: (email: string) => Promise<void>;
    handleUpdateExchangeRate: (rate: number, spread: number) => Promise<boolean>;
    handleDeleteUser: (userId: string) => Promise<boolean>;
    handleToggleUserStatus: (userId: string, isDeactivated: boolean) => Promise<boolean>;
    getUserWithdrawalMethods: (userId: string) => Promise<any[]>;
    // Fund Account CRUD
    handleCreateFundAccount: (data: any) => Promise<true | undefined>;
    handleUpdateFundAccount: (id: string, data: any) => Promise<true | undefined>;
    handleAssignUserToFundAccount: (fundAccountId: string, userId: string, allocatedAmountUsd: number) => Promise<true | undefined>;
    handleRemoveUserFromFundAccount: (memberId: string) => Promise<void>;
    handleAddPerformanceSnapshot: (fundAccountId: string, data: any) => Promise<true | undefined>;
    handleEditPerformanceSnapshot: (snapshotId: string, fundAccountId: string, data: any) => Promise<true | undefined>;
    handleDeletePerformanceSnapshot: (snapshotId: string) => Promise<void>;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function AdminProvider({ children }: { children: React.ReactNode }) {
    const { user: authUser } = useAuth();
    const [users, setUsers] = useState<any[]>([]);
    const [kycQueue, setKycQueue] = useState<any[]>([]);
    const [kycDrafts, setKycDrafts] = useState<any[]>([]);
    const [deposits, setDeposits] = useState<any[]>([]);
    const [withdrawals, setWithdrawals] = useState<any[]>([]);
    const [platformStats, setPlatformStats] = useState({ totalBalance: 0, totalBalanceUSD: 0, totalProfit: 0, totalProfitUSD: 0, totalAssets: 0, totalAssetsUSD: 0, userCount: 0, verifiedCount: 0 });
    const [forexHistory, setForexHistory] = useState<any[]>([]);
    const [verificationLogs, setVerificationLogs] = useState<any[]>([]);
    const [combinedAuditLogs, setCombinedAuditLogs] = useState<AuditEntry[]>([]);
    const [forexRate, setForexRate] = useState(4.0); // Default fallback
    const [forexSpread, setForexSpread] = useState(0.20);
    const [loading, setLoading] = useState(true);
    // Fund Accounts
    const [fundAccounts, setFundAccounts] = useState<any[]>([]);
    const [fundAccountMembers, setFundAccountMembers] = useState<any[]>([]);
    const [fundAccountPerformance, setFundAccountPerformance] = useState<any[]>([]);

    const showToast = useCallback((msg: string) => notify(msg, "success"), []);

    const fetchData = useCallback(async (isSilent = false) => {
        if (!isSilent) setLoading(true);
        try {
            // 1. Rate first: every USD figure below may need it
            const { data: settings, error: settingsError } = await supabase
                .from('platform_settings')
                .select('key, value')
                .in('key', ['usd_to_myr_rate', 'forex_spread_rm']);
            if (settingsError) throw settingsError;
            const setting = (key: string) => settings?.find((row) => row.key === key)?.value;
            const forexRate = Number(setting('usd_to_myr_rate')) || 4.4;
            const forexSpread = Number(setting('forex_spread_rm') ?? 0.20);
            setForexRate(forexRate);
            setForexSpread(forexSpread);

            // 2. Profiles and transactions
            const [profileList, rawTxs] = await Promise.all([
                fetchAll<any>((from, to) => supabase.from('profiles').select('*')
                    .order('created_at', { ascending: false }).order('id').range(from, to)),
                fetchAll<any>((from, to) => supabase.from('transactions').select('*')
                    .order('created_at', { ascending: false }).order('id').range(from, to)),
            ]);
            const profileById = new Map(profileList.map((p) => [p.id, p]));
            const txList = rawTxs.map((t) => ({ ...t, profiles: profileById.get(t.user_id) ?? null }));
            const txsByUser = new Map<string, any[]>();
            rawTxs.forEach((t) => {
                const list = txsByUser.get(t.user_id);
                if (list) list.push(t); else txsByUser.set(t.user_id, [t]);
            });

            const enrichedUsers = profileList.map((p: any) => {
                const balanceUSD = Number(p.balance_usd ?? 0);
                const ledger = computeLedger(txsByUser.get(p.id) ?? [], balanceUSD, forexRate);
                const withdrawableBalanceUSD = ledger.matureCapitalUSD + ledger.profitUSD;

                return {
                    ...p,
                    total_investment: balanceUSD * forexRate,
                    total_investment_usd: balanceUSD,
                    withdrawable_balance: withdrawableBalanceUSD * (forexRate - forexSpread),
                    withdrawable_balance_usd: withdrawableBalanceUSD,
                    locked_capital: ledger.lockedCapitalUSD * forexRate,
                    locked_capital_usd: ledger.lockedCapitalUSD,
                    profit_usd: ledger.profitUSD,
                    total_assets_usd: balanceUSD + ledger.profitUSD,
                    mature_capital_usd: ledger.matureCapitalUSD,
                    next_maturity_date: ledger.unlockDate,
                    last_deposit_date: ledger.lastDepositDate,
                    lock_months: ledger.lockMonths,
                    dividend_wallet_usd: ledger.profitUSD,
                    total_withdrawn_usd: ledger.totalWithdrawnUSD
                };
            });

            setUsers(enrichedUsers);
            setKycQueue(enrichedUsers.filter((u) => u.kyc_status === 'Pending' && !u.archived_at));
            setKycDrafts(enrichedUsers.filter((u) => u.kyc_status === 'Draft' && !u.archived_at && u.role !== 'admin'));

            // Calculate Global Platform Stats using Unified enrichedUsers
            const stats = enrichedUsers.reduce((acc: any, p: any) => {
                const currentBalanceUSD = p.total_investment_usd;
                const currentProfitUSD = p.profit_usd;
                return {
                    totalBalance: acc.totalBalance + (currentBalanceUSD * forexRate),
                    totalBalanceUSD: acc.totalBalanceUSD + currentBalanceUSD,
                    totalProfit: acc.totalProfit + (currentProfitUSD * forexRate),
                    totalProfitUSD: acc.totalProfitUSD + currentProfitUSD,
                    totalAssets: acc.totalAssets + (currentBalanceUSD + currentProfitUSD) * forexRate,
                    totalAssetsUSD: acc.totalAssetsUSD + currentBalanceUSD + currentProfitUSD,
                    userCount: acc.userCount + 1,
                    verifiedCount: acc.verifiedCount + (p.kyc_status === 'Verified' ? 1 : 0)
                };
            }, { totalBalance: 0, totalBalanceUSD: 0, totalProfit: 0, totalProfitUSD: 0, totalAssets: 0, totalAssetsUSD: 0, userCount: 0, verifiedCount: 0 });
            setPlatformStats(stats as any);

            setDeposits(txList.filter((t: any) => t.type?.toLowerCase() === 'deposit'));
            setWithdrawals(txList.filter((t: any) => t.type?.toLowerCase() === 'withdrawal'));

            // 4. Fetch Verification Logs
            const logs = await fetchAll<any>((from, to) => supabase.from('verification_logs').select('*')
                .order('created_at', { ascending: false }).order('id').range(from, to));
            setVerificationLogs(logs);

            // 5. Combine Audit Logs
            setCombinedAuditLogs(auditEntries(txList, logs, profileById, forexRate));



            // 7. Fetch Forex History
            const { data: fHistory, error: historyError } = await supabase
                .from('forex_history')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(200);
            if (historyError) throw historyError;
            setForexHistory(fHistory);

            // 10. Fetch Fund Accounts
            const { data: faList, error: fundsError } = await supabase
                .from('fund_accounts')
                .select('*')
                .order('created_at', { ascending: false });
            if (fundsError) throw fundsError;
            setFundAccounts(faList);

            setFundAccountMembers(await fetchAll<any>((from, to) => supabase
                .from('fund_account_members')
                .select('*, profiles(id, full_name, email, username, balance_usd)')
                .order('joined_at', { ascending: false }).order('id').range(from, to)));

            const fapList = await fetchAll<any>((from, to) => supabase.from('fund_account_performance').select('*')
                .order('snapshot_date', { ascending: false }).order('id').range(from, to));
            setFundAccountPerformance(fapList);

        } catch (error) {
            console.error("Error fetching admin data:", error);
            notify(inLang("Could not load the data. Please refresh the page.", "无法加载资料，请刷新页面。"));
        } finally {
            if (!isSilent) setLoading(false);
        }
    }, []);

    const usd = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const clientOf = (tx: any) => users.find((u) => u.id === tx.user_id) ?? tx.profiles;
    const nameOf = (user: any) => user?.full_name || user?.email || "-";
    const labels = () => ({
        client: inLang("Client", "客户"),
        amount: inLang("Amount", "金额"),
        result: inLang("Result", "结果"),
    });

    /** Runs one database action; the database does all of it or none of it. */
    const runMoneyAction = async (fn: string, args: Record<string, unknown>, success: string) => {
        const { error } = await supabase.rpc(fn, args);
        if (error) notify(error.message);
        else showToast(success);
        fetchData(true);
        return !error;
    };

    const handleApproveDeposit = async (tx: any) => {
        const user = clientOf(tx);
        const amountUSD = txUSD(tx, forexRate);
        const l = labels();
        const confirmed = await confirmAction({
            title: inLang("Approve this deposit?", "批准此笔存款？"),
            rows: [
                [l.client, nameOf(user)],
                [l.amount, usd(amountUSD)],
                [l.result, inLang(
                    `Principal becomes ${usd(Number(user?.balance_usd || 0) + amountUSD)}`,
                    `本金变为 ${usd(Number(user?.balance_usd || 0) + amountUSD)}`)],
            ],
            confirmLabel: inLang("Approve", "批准"),
        });
        if (!confirmed) return false;
        const ok = await runMoneyAction('admin_approve_deposit', { p_tx_id: tx.id },
            inLang("Deposit approved. The client's account is credited.", "存款已批准并入账。"));
        if (ok && user?.email) {
            sendDepositApprovedEmailAction(user.email, nameOf(user), amountUSD.toString(), "USD")
                .catch(e => console.error("Email Error:", e));
        }
        return ok;
    };

    const handleRejectDeposit = async (tx: any) => {
        const reason = "The payment slip could not be verified";
        const user = clientOf(tx);
        const amountUSD = txUSD(tx, forexRate);
        const l = labels();
        const confirmed = await confirmAction({
            title: inLang("Reject this deposit?", "拒绝此笔存款？"),
            rows: [
                [l.client, nameOf(user)],
                [l.amount, usd(amountUSD)],
                [l.result, inLang("Not credited. The client will be emailed.", "不入账，并以电邮通知客户")],
            ],
            confirmLabel: inLang("Reject", "拒绝"),
            danger: true,
        });
        if (!confirmed) return false;
        const ok = await runMoneyAction('admin_reject_deposit', { p_tx_id: tx.id, p_reason: reason },
            inLang("Deposit rejected.", "存款已拒绝。"));
        if (ok && user?.email) {
            sendDepositRejectedEmailAction(user.email, nameOf(user), amountUSD.toString(), "USD", reason)
                .catch(e => console.error("Email Error:", e));
        }
        return ok;
    };

    const withdrawalRows = (tx: any, result: string): [string, string][] => {
        const { grossUSD, penaltyUSD, netUSD } = withdrawalBreakdown(tx, forexRate);
        const l = labels();
        return [
            [l.client, nameOf(clientOf(tx))],
            [l.amount, usd(grossUSD)],
            ...(penaltyUSD > 0 ? [[inLang("Penalty (40%)", "罚金 (40%)"), `-${usd(penaltyUSD)}`] as [string, string]] : []),
            [inLang("Client receives", "客户实收"), usd(netUSD)],
            [l.result, result],
        ];
    };

    /** Penalty lines for the emails; null when no penalty applies. */
    const emailBreakdown = (tx: any) => {
        const { grossUSD, penaltyUSD, netUSD } = withdrawalBreakdown(tx, forexRate);
        return penaltyUSD > 0 ? { grossAmount: grossUSD, penaltyAmount: penaltyUSD, netPayout: netUSD } : null;
    };

    // No email on acceptance: the client already got "Withdrawal Processing" and
    // will get "Funds Released" on completion.
    const handleApproveWithdrawal = async (tx: any) => {
        const confirmed = await confirmAction({
            title: inLang("Approve this withdrawal?", "批准此笔提款？"),
            rows: withdrawalRows(tx, inLang("Next: make the payment, then mark it as paid", "下一步：付款后标记为已付款")),
            confirmLabel: inLang("Approve", "批准"),
        });
        return confirmed && runMoneyAction('admin_accept_withdrawal', { p_tx_id: tx.id },
            inLang("Withdrawal approved. Awaiting payment.", "提款已批准，待付款。"));
    };

    const handleCompleteWithdrawal = async (tx: any) => {
        const confirmed = await confirmAction({
            title: inLang("Mark this withdrawal as paid?", "标记此笔提款为已付款？"),
            body: inLang("Make the payment first. This cannot be undone.", "请先完成付款。此操作无法撤销。"),
            rows: withdrawalRows(tx, inLang("Completed. The client will be emailed.", "已完成，并以电邮通知客户")),
            confirmLabel: inLang("Mark as Paid", "标记为已付款"),
        });
        if (!confirmed) return false;
        const ok = await runMoneyAction('admin_release_withdrawal', { p_tx_id: tx.id },
            inLang("Withdrawal marked as paid.", "提款已标记为已付款。"));
        const user = clientOf(tx);
        if (ok && user?.email) {
            sendWithdrawalCompletedEmailAction(user.email, nameOf(user),
                withdrawalBreakdown(tx, forexRate).grossUSD.toString(), "USD", emailBreakdown(tx)
            ).catch(e => console.error("Email Error:", e));
        }
        return ok;
    };

    // The reason form shows the amount and where it goes, and is the confirmation.
    const handleRejectWithdrawal = async (tx: any, reason: string) => {
        const toCapital = tx.metadata?.withdrawal_source === 'Capital';
        const { grossUSD } = withdrawalBreakdown(tx, forexRate);
        const ok = await runMoneyAction('admin_reject_withdrawal', { p_tx_id: tx.id, p_reason: reason },
            toCapital
                ? inLang("Withdrawal rejected. The amount was returned to principal.", "提款已拒绝，资金已退回本金。")
                : inLang("Withdrawal rejected. The amount was returned to dividends.", "提款已拒绝，资金已退回股息。"));
        const user = clientOf(tx);
        if (ok && user?.email) {
            sendWithdrawalRejectedEmailAction(user.email, nameOf(user), grossUSD.toString(), "USD", reason, emailBreakdown(tx))
                .catch(e => console.error("Email Error:", e));
        }
        return ok;
    };

    const handleAdjustBalance = async (user: any, amountUSD: number, type: "balance" | "profit", reason: string) => {
        const current = Number((type === "profit" ? user.profit_usd : user.balance_usd) || 0);
        const bucket = type === "profit" ? inLang("Dividends", "股息") : inLang("Principal", "本金");
        const l = labels();
        const confirmed = await confirmAction({
            title: inLang("Adjust this balance?", "调整此结余？"),
            body: type === "balance" && amountUSD > 0
                ? inLang("Added principal counts as a new deposit and restarts the lock-in period.", "新增本金视为新存款，锁定期将重新计算。")
                : undefined,
            rows: [
                [l.client, nameOf(user)],
                [l.amount, `${amountUSD < 0 ? "-" : "+"}${usd(Math.abs(amountUSD))}`],
                [l.result, `${bucket}: ${usd(current)} → ${usd(current + amountUSD)}`],
            ],
            danger: amountUSD < 0,
        });
        if (!confirmed) return false;
        const ok = await runMoneyAction('admin_adjust_balance',
            { p_user_id: user.id, p_amount: amountUSD, p_kind: type, p_reason: reason },
            inLang("Balance adjusted.", "结余已调整。"));
        if (ok && type === "profit" && amountUSD > 0) {
            sendDividendEmailAction(user.email, nameOf(user), amountUSD.toString(), "USD")
                .catch(e => console.error("Email Error:", e));
        }
        return ok;
    };

    const alreadyReviewed = () => {
        notify(inLang("This application has already been reviewed.", "此申请已审核。"));
        fetchData(true);
        return true;
    };
    const logKyc = async (entry: Record<string, unknown>) => {
        const { error } = await supabase.from('verification_logs').insert(entry);
        if (error) {
            console.error("KYC log:", error);
            notify(inLang("The decision was saved, but not recorded in the audit log.", "审核结果已保存，但未能记入操作记录。"));
        }
    };

    const handleApproveKyc = async (userId: string) => {
        try {
            const { data: reviewed, error: updateError } = await supabase
                .from('profiles')
                .update({ 
                    kyc_status: 'Verified', 
                    is_verified: true,
                    verified_at: new Date().toISOString()
                })
                .eq('id', userId).eq('kyc_status', 'Pending')
                .select('id');

            if (updateError) throw updateError;
            if (!reviewed.length) return alreadyReviewed();

            const user = users.find(u => u.id === userId);
            await logKyc({
                    user_id: userId,
                    user_email: user?.email,
                    admin_id: authUser?.id,
                    admin_username: authUser?.user_metadata?.full_name || "Admin",
                    action_taken: 'KYC Verified'
                });

            // Send Email for KYC Approval (with referrer notification if applicable)
            if (user) {
                sendKYCVerificationEmailsAction(
                    user.email,
                    user.referred_by || null,
                    user.full_name || user.email
                ).catch(e => console.error("Email Error:", e));
            }

            showToast(inLang("Client verified.", "客户身份已验证。"));
            fetchData(true);
            return true;
        } catch (err: any) {
            notify(err.message);
            return false;
        }
    };

    const handleRejectKyc = async (userId: string, reason: string) => {
        try {
            const { data: reviewed, error: updateError } = await supabase
                .from('profiles')
                .update({ 
                    kyc_status: 'Rejected', 
                    is_verified: false,
                    rejection_reason: reason
                })
                .eq('id', userId).eq('kyc_status', 'Pending')
                .select('id');

            if (updateError) throw updateError;
            if (!reviewed.length) return alreadyReviewed();

            const user = users.find(u => u.id === userId);
            await logKyc({
                    user_id: userId,
                    user_email: user?.email,
                    admin_id: authUser?.id,
                    admin_username: authUser?.user_metadata?.full_name || "Admin",
                    action_taken: 'KYC Rejected',
                    rejection_reason: reason
                });

            // Send Email for KYC Rejection
            if (user?.email) {
                sendKYCRejectionEmailAction(
                    user.email,
                    user.full_name || user.email,
                    reason
                ).catch(e => console.error("Email Error:", e));
            }

            showToast(inLang("Application rejected.", "申请已拒绝。"));
            fetchData(true);
            return true;
        } catch (err: any) {
            notify(err.message);
            return false;
        }
    };

    const handleUpdatePortfolio = async (userId: string, data: any) => {
        try {
            const { error } = await supabase
                .from('profiles')
                .update({
                    portfolio_platform_name: data.platform,
                    portfolio_account_id: data.account_id,
                    internal_remarks: data.remarks
                })
                .eq('id', userId);
            
            if (error) throw error;
            if (data.password) {
                const { error: passwordError } = await supabase.rpc('admin_set_portfolio_password', { p_user_id: userId, p_password: data.password });
                if (passwordError) throw passwordError;
            }
            showToast(inLang("Fund allocation saved.", "资金分配已保存。"));
            await fetchData(true);
            return true;
        } catch (err: any) {
            notify(err.message);
            return false;
        }
    };

    const handleResetUserPassword = async (email: string) => {
        try {
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/reset-password`,
            });
            if (error) throw error;
            showToast(inLang("Password reset email sent.", "重置密码电邮已发送。"));
        } catch (err: any) {
            notify(err.message);
        }
    };

    const handleUpdateExchangeRate = async (rate: number, spread: number) => {
        const change = (from: number, to: number) => from === to ? to.toFixed(4) : `${from.toFixed(4)} → ${to.toFixed(4)}`;
        const move = Math.abs(rate - forexRate) / forexRate * 100;
        const confirmed = await confirmAction({
            title: inLang("Change the exchange rate?", "更改汇率？"),
            body: move >= 5
                ? inLang(`The rate moves by ${move.toFixed(1)}%. Please check that it is typed correctly. Clients see it at once.`, `汇率变动 ${move.toFixed(1)}%，请确认输入无误。客户会立即看到新汇率。`)
                : inLang("Clients see the new rates at once.", "客户会立即看到新汇率。"),
            danger: move >= 5,
            rows: [
                [inLang("Rate", "汇率"), change(forexRate, rate)],
                [inLang("Spread", "点差"), change(forexSpread, spread)],
                [inLang("Deposit rate", "存款汇率"), change(forexRate + forexSpread, rate + spread)],
                [inLang("Withdrawal rate", "提款汇率"), change(forexRate - forexSpread, rate - spread)],
            ],
            confirmLabel: inLang("Change rate", "更改汇率"),
        });
        if (!confirmed) return false;
        return runMoneyAction('admin_set_exchange_rate', { p_rate: rate, p_spread: spread }, inLang("Exchange rate changed.", "汇率已更改。"));
    };

    const callAdminApi = async (path: string, body: Record<string, unknown>, success: string) => {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(path, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token ?? ""}` },
            body: JSON.stringify(body),
        }).catch(() => null);
        const data = await res?.json().catch(() => null);
        if (res?.ok) showToast(success);
        else notify(data?.error || inLang("The request failed. Please try again.", "请求失败，请重试。"));
        fetchData(true);
        return !!res?.ok;
    };

    const handleDeleteUser = async (userId: string) => {
        const user = users.find((u) => u.id === userId);
        const l = labels();
        const confirmed = await confirmAction({
            title: inLang("Archive this client?", "归档此客户？"),
            rows: [
                [l.client, nameOf(user)],
                [inLang("Current balance", "目前结余"), usd(Number(user?.total_assets_usd || 0))],
                [l.result, inLang("The client cannot log in. All records are kept.", "客户无法登入，所有记录均保留")],
            ],
            confirmLabel: inLang("Archive", "归档"),
            danger: true,
        });
        return confirmed && callAdminApi("/api/admin/users/delete", { userId },
            inLang("Client archived. All records are kept.", "客户已归档，所有记录均已保留。"));
    };

    const handleToggleUserStatus = async (userId: string, isDeactivated: boolean) => {
        const l = labels();
        const confirmed = await confirmAction({
            title: isDeactivated ? inLang("Suspend this client?", "暂停此客户？") : inLang("Reactivate this client?", "重新启用此客户？"),
            rows: [
                [l.client, nameOf(users.find((u) => u.id === userId))],
                [l.result, isDeactivated
                    ? inLang("The client cannot log in. KYC status stays the same.", "客户无法登入，KYC 状态不变")
                    : inLang("The client can log in again. KYC status stays the same.", "客户可重新登入，KYC 状态不变")],
            ],
            danger: isDeactivated,
        });
        return confirmed && callAdminApi("/api/admin/users/status", { userId, isDeactivated },
            isDeactivated ? inLang("Client suspended.", "客户已暂停。") : inLang("Client reactivated.", "客户已重新启用。"));
    };

    const getUserWithdrawalMethods = async (userId: string) => {
        try {
            const { data, error } = await supabase
                .from('withdrawal_methods')
                .select('*')
                .eq('user_id', userId)
                .eq('type', 'BANK')
                .order('is_default', { ascending: false });
            
            if (error) throw error;
            return data || [];
        } catch (err: any) {
            console.error("Error fetching withdrawal methods:", err);
            return [];
        }
    };

    // ── Fund Account CRUD ────────────────────────────────────────────
    const handleCreateFundAccount = async (data: any) => {
        try {
            if (!data.account_name?.trim() || !data.account_code?.trim()) throw new Error(inLang('Enter a fund name and code.', '请填写基金名称和代码。'));
            if (Number(data.initial_capital || 0) < 0 || Number(data.current_capital || 0) < 0) throw new Error(inLang('The fund value cannot be below zero.', '基金总值不能小于零。'));
            const { error } = await supabase.from('fund_accounts').insert({
                account_name: data.account_name,
                account_code: data.account_code,
                platform_name: data.platform_name || null,
                description: data.description || null,
                initial_capital: Number(data.initial_capital || 0),
                current_capital: Number(data.initial_capital || 0),
                fund_start_date: data.fund_start_date || null,
                base_currency: 'USD',
                is_active: true
            });
            if (error) throw error;
            showToast(inLang("Fund added.", "基金已新增。"));
            await fetchData(true);
            return true;
        } catch (err: any) {
            notify(err.message);
        }
    };

    const handleUpdateFundAccount = async (id: string, data: any) => {
        try {
            if (!data.account_name?.trim() || !data.account_code?.trim()) throw new Error(inLang('Enter a fund name and code.', '请填写基金名称和代码。'));
            if (Number(data.initial_capital || 0) < 0 || Number(data.current_capital || 0) < 0) throw new Error(inLang('The fund value cannot be below zero.', '基金总值不能小于零。'));
            const { error } = await supabase.from('fund_accounts').update({
                account_name: data.account_name,
                account_code: data.account_code,
                platform_name: data.platform_name || null,
                description: data.description || null,
                current_capital: Number(data.current_capital),
                fund_start_date: data.fund_start_date || null,
                is_active: data.is_active
            }).eq('id', id);
            if (error) throw error;
            showToast(inLang("Fund saved.", "基金已保存。"));
            await fetchData(true);
            return true;
        } catch (err: any) {
            notify(err.message);
        }
    };

    const handleAssignUserToFundAccount = async (fundAccountId: string, userId: string, allocatedAmountUsd: number) => {
        try {
            if (!(allocatedAmountUsd >= 0)) throw new Error(inLang('The amount cannot be below zero.', '金额不能小于零。'));
            const { error } = await supabase.from('fund_account_members').upsert({
                fund_account_id: fundAccountId,
                user_id: userId,
                allocated_amount_usd: Number(allocatedAmountUsd)
            }, { onConflict: 'fund_account_id,user_id' });
            if (error) throw error;

            // Notify the user
            const targetUser = users.find(u => u.id === userId);
            const fund = fundAccounts.find(f => f.id === fundAccountId);
            if (targetUser?.email && fund) {
                sendFundAccountAssignmentEmailAction(
                    targetUser.email,
                    targetUser.full_name || targetUser.email,
                    fund.account_name,
                    Number(allocatedAmountUsd)
                ).catch(e => console.error('Email Error:', e));
            }

            showToast(inLang("Client added to the fund.", "客户已加入基金。"));
            await fetchData(true);
            return true;
        } catch (err: any) {
            notify(err.message);
        }
    };

    const handleRemoveUserFromFundAccount = async (memberId: string) => {
        try {
            if (!(await confirmAction({ title: inLang("Remove this client from the fund?", "将此客户移出该基金？"), danger: true }))) return;

            // Capture user/fund context BEFORE deletion so we can email
            const member = fundAccountMembers.find(m => m.id === memberId);
            const targetUser = member ? users.find(u => u.id === member.user_id) : null;
            const fund = member ? fundAccounts.find(f => f.id === member.fund_account_id) : null;

            const { error } = await supabase.from('fund_account_members').delete().eq('id', memberId);
            if (error) throw error;

            if (targetUser?.email && fund) {
                sendFundAccountRemovalEmailAction(
                    targetUser.email,
                    targetUser.full_name || targetUser.email,
                    fund.account_name
                ).catch(e => console.error('Email Error:', e));
            }

            showToast(inLang("Client removed from the fund.", "客户已移出基金。"));
            await fetchData(true);
        } catch (err: any) {
            notify(err.message);
        }
    };

    /** A fund is worth what its newest snapshot says, whichever snapshot was just changed. */
    const syncFundCapital = async (fundAccountId: string) => {
        const { data, error } = await supabase
            .from('fund_account_performance')
            .select('closing_capital')
            .eq('fund_account_id', fundAccountId)
            .not('is_deleted', 'is', true)
            .order('snapshot_date', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(1);
        if (error) throw error;
        // The last result was deleted: back to the starting value.
        const value = data.length ? data[0].closing_capital : fundAccounts.find((f) => f.id === fundAccountId)?.initial_capital;
        if (value == null) return;
        const { error: updateError } = await supabase
            .from('fund_accounts').update({ current_capital: value }).eq('id', fundAccountId);
        if (updateError) throw updateError;
    };

    const checkResult = (data: any, fundAccountId: string, ownId?: string) => {
        if (!data.snapshot_date) throw new Error(inLang("Enter a date.", "请填写日期。"));
        if (data.snapshot_date > localToday()) throw new Error(inLang("The date cannot be in the future.", "日期不能是未来日期。"));
        if (!(Number(data.opening_capital) > 0)) throw new Error(inLang("The opening value must be above zero.", "期初总值必须大于零。"));
        if (!(Number(data.closing_capital) > 0)) throw new Error(inLang("The closing value must be above zero.", "期末总值必须大于零。"));
        if (fundAccountPerformance.some(p => p.id !== ownId && p.fund_account_id === fundAccountId && !p.is_deleted
            && p.snapshot_date === data.snapshot_date && p.snapshot_type === data.snapshot_type)) {
            throw new Error(inLang("A result is already saved for this date. Edit that result, or choose another date.", "此日期已有表现记录，请编辑该记录或选择其他日期。"));
        }
    };

    const handleAddPerformanceSnapshot = async (fundAccountId: string, data: any) => {
        try {
            const openingCapital = Number(data.opening_capital || 0);
            const closingCapital = Number(data.closing_capital || 0);

            checkResult(data, fundAccountId);

            const gainLossAmount = closingCapital - openingCapital;
            const gainLossPercent = openingCapital !== 0 ? (gainLossAmount / openingCapital) * 100 : 0;

            const { error } = await supabase.from('fund_account_performance').insert({
                fund_account_id: fundAccountId,
                snapshot_date: data.snapshot_date,
                snapshot_type: data.snapshot_type,
                opening_capital: openingCapital,
                closing_capital: closingCapital,
                gain_loss_amount: gainLossAmount,
                gain_loss_percent: gainLossPercent,
                notes: data.notes || null,
                entered_by_id: authUser?.id || null,
                entered_by_name: authUser?.user_metadata?.full_name || authUser?.email || 'Admin',
            });
            if (error) throw error;

            await syncFundCapital(fundAccountId);

            showToast(inLang("Result added.", "表现记录已新增。"));
            await fetchData(true);
            return true;
        } catch (err: any) {
            notify(err.message);
        }
    };

    const handleEditPerformanceSnapshot = async (snapshotId: string, fundAccountId: string, data: any) => {
        try {
            const openingCapital = Number(data.opening_capital || 0);
            const closingCapital = Number(data.closing_capital || 0);

            checkResult(data, fundAccountId, snapshotId);

            const gainLossAmount = closingCapital - openingCapital;
            const gainLossPercent = openingCapital !== 0 ? (gainLossAmount / openingCapital) * 100 : 0;

            // Preserve original values on first edit
            const existing = fundAccountPerformance.find(p => p.id === snapshotId);
            const preserveOriginals = !existing?.original_opening_capital ? {
                original_opening_capital: existing?.opening_capital,
                original_closing_capital: existing?.closing_capital,
            } : {};

            const { error } = await supabase.from('fund_account_performance').update({
                opening_capital: openingCapital,
                closing_capital: closingCapital,
                gain_loss_amount: gainLossAmount,
                gain_loss_percent: gainLossPercent,
                notes: data.notes || null,
                snapshot_date: data.snapshot_date,
                snapshot_type: data.snapshot_type,
                edited_at: new Date().toISOString(),
                edited_by: authUser?.user_metadata?.full_name || authUser?.email || 'Admin',
                ...preserveOriginals,
            }).eq('id', snapshotId);
            if (error) throw error;

            await syncFundCapital(fundAccountId);

            showToast(inLang("Result saved.", "表现记录已保存。"));
            await fetchData(true);
            return true;
        } catch (err: any) {
            notify(err.message);
        }
    };

    const handleDeletePerformanceSnapshot = async (snapshotId: string) => {
        try {
            if (!(await confirmAction({ title: inLang("Delete this result?", "删除此表现记录？"), body: inLang("Clients will no longer see it. This cannot be undone here.", "客户将不再看到此记录。删除后无法在此恢复。"), danger: true }))) return;
            const { error } = await supabase.from('fund_account_performance').update({
                is_deleted: true,
                deleted_by: authUser?.user_metadata?.full_name || authUser?.email || 'Admin',
                deleted_at: new Date().toISOString(),
            }).eq('id', snapshotId);
            if (error) throw error;
            const snapshot = fundAccountPerformance.find(p => p.id === snapshotId);
            if (snapshot) await syncFundCapital(snapshot.fund_account_id);
            showToast(inLang("Result deleted.", "表现记录已删除。"));
            await fetchData(true);
        } catch (err: any) {
            notify(err.message);
        }
    };

    useEffect(() => {
        fetchData();

        // One action can change many rows; refresh once they settle.
        let timer: ReturnType<typeof setTimeout>;
        const refreshSoon = () => {
            clearTimeout(timer);
            timer = setTimeout(() => fetchData(true), 500);
        };
        const channel = supabase
            .channel('admin-realtime-sync')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, refreshSoon)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, refreshSoon)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_settings' }, refreshSoon)
            .subscribe((status) => {
                if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.error("[ADMIN REALTIME] Subscription failed/timed out. Status:", status);
                }
            });

        return () => {
            clearTimeout(timer);
            supabase.removeChannel(channel);
        };
    }, [fetchData]);

    return (
        <AdminContext.Provider value={{ 
            users, 
            kycQueue, 
            kycDrafts,
            deposits, 
            withdrawals, 
            platformStats, 
            forexHistory, 
            verificationLogs, 
            combinedAuditLogs,
            loading, 
            forexRate,
            forexSpread,
            fundAccounts,
            fundAccountMembers,
            fundAccountPerformance,
            showToast,
            refreshData: fetchData,
            handleApproveDeposit,
            handleRejectDeposit,
            handleApproveWithdrawal,
            handleCompleteWithdrawal,
            handleRejectWithdrawal,
            handleAdjustBalance,
            handleApproveKyc,
            handleRejectKyc,
            handleUpdatePortfolio,
            handleResetUserPassword,
            handleUpdateExchangeRate,
            handleDeleteUser,
            handleToggleUserStatus,
            getUserWithdrawalMethods,
            handleCreateFundAccount,
            handleUpdateFundAccount,
            handleAssignUserToFundAccount,
            handleRemoveUserFromFundAccount,
            handleAddPerformanceSnapshot,
            handleEditPerformanceSnapshot,
            handleDeletePerformanceSnapshot
        }}>
            {children}
        </AdminContext.Provider>
    );
}

export const useAdmin = () => {
    const context = useContext(AdminContext);
    if (context === undefined) {
        throw new Error("useAdmin must be used within an AdminProvider");
    }
    return context;
};
