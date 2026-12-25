"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "./AuthProvider";
import { useSettings } from "./SettingsProvider";
import { computeLedger, isCapitalDeposit, isEarning } from "@/lib/ledger";
import { fetchAll } from "@/lib/fetchAll";
import { inLang, notify } from "@/components/Feedback";

interface UserContextType {
    userProfile: any;
    transactions: any[];
    dividendHistory: any[];
    referredUsers: any[];
    referredCount: number;
    referredTotalCapital: number;
    withdrawalMethods: any[];
    fundAccounts: any[];
    loading: boolean;
    requiresDepositAgreement: boolean;
    refreshData: () => Promise<void>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const [userProfile, setUserProfile] = useState<any>(null);
    const [transactions, setTransactions] = useState<any[]>([]);
    const [dividendHistory, setDividendHistory] = useState<any[]>([]);
    const [referredUsers, setReferredUsers] = useState<any[]>([]);
    const [referredCount, setReferredCount] = useState(0);
    const [referredTotalCapital, setReferredTotalCapital] = useState(0);
    const [withdrawalMethods, setWithdrawalMethods] = useState<any[]>([]);
    const [fundAccounts, setFundAccounts] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [hasSignedAnyDepositAgreement, setHasSignedAnyDepositAgreement] = useState<boolean>(true);
    const [hasCompletedDeposit, setHasCompletedDeposit] = useState<boolean>(false);

    const { forexRate: rawForexRate, withdrawalRate } = useSettings();
    const forexRate = rawForexRate > 0 ? rawForexRate : 4.4;

    const fetchData = useCallback(async () => {
        if (!user?.id) return;
        
        setLoading(true);
        try {
            // 1. Fetch Profile
            const { data: profile, error: profileError } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', user.id)
                .maybeSingle();
            if (profileError) throw profileError;

            // 2. Fetch Transactions
            const txs = await fetchAll<any>((from, to) => supabase
                .from('transactions')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false })
                .order('id')
                .range(from, to));

            // 3. Process Data
            if (profile) {
                // Has any approved/completed Deposit row — used to gate the
                // first-deposit T&C agreement prompt.
                setHasCompletedDeposit(txs.some((tx) =>
                    tx.type === "Deposit" && isCapitalDeposit(tx) && ["Approved", "Completed"].includes(tx.status)));

                const balanceUSD = Number(profile.balance_usd || 0);
                const ledger = computeLedger(txs, balanceUSD, forexRate);
                const { profitUSD, matureCapitalUSD, lockedCapitalUSD } = ledger;
                const withdrawableBalanceUSD = matureCapitalUSD + profitUSD;

                const fullProfile = {
                    ...user,
                    ...profile,
                    fullName: profile.full_name || user.user_metadata?.full_name,
                    total_assets: (balanceUSD + profitUSD) * forexRate, // RM value for legacy display only
                    total_assets_usd: balanceUSD + profitUSD,
                    withdrawable_balance: withdrawableBalanceUSD * withdrawalRate,
                    withdrawable_balance_usd: withdrawableBalanceUSD,
                    mature_capital_usd: matureCapitalUSD,
                    mature_capital_rm: matureCapitalUSD * withdrawalRate,
                    dividend_withdrawable_usd: profitUSD,
                    dividend_withdrawable_rm: profitUSD * withdrawalRate,
                    locked_capital: lockedCapitalUSD * forexRate, // RM value for legacy display
                    locked_capital_usd: lockedCapitalUSD,
                    total_deposited: ledger.totalDepositedUSD * forexRate,
                    total_deposited_usd: ledger.totalDepositedUSD,
                    total_withdrawn: ledger.totalWithdrawnUSD * withdrawalRate,
                    total_withdrawn_usd: ledger.totalWithdrawnUSD,
                    total_investment: balanceUSD * forexRate,
                    total_investment_usd: balanceUSD,
                    totalEquity: balanceUSD + profitUSD,
                    balanceUSD: balanceUSD,
                    profit_rm: profitUSD * forexRate,
                    profit_usd: profitUSD,
                    lifetime_dividends_usd: ledger.lifetimeDividendsUSD,
                    accumulated_dividend_rm: ledger.lifetimeDividendsUSD * forexRate, // Accumulated is historical gross
                    next_maturity_date: ledger.unlockDate,
                    last_deposit_date: ledger.lastDepositDate,
                    lock_months: ledger.lockMonths
                };

                setFailed(false);
                setUserProfile(fullProfile);
                setTransactions(txs);

                setDividendHistory(txs.filter((t) => isEarning(t) && ['Approved', 'Completed'].includes(t.status)).reverse());

                // 4. Referral Fetching via server-side API (bypasses RLS)
                const fetchReferrals = async () => {
                    const inviterUsername = profile?.username || user.user_metadata?.username || '';
                    if (!inviterUsername) {
                        setReferredUsers([]);
                        setReferredCount(0);
                        setReferredTotalCapital(0);
                        return;
                    }

                    try {
                        const { data: { session } } = await supabase.auth.getSession();
                        const res = await fetch('/api/user/referrals', {
                            headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
                        });

                        const json = await res.json();

                        const uniqueRefs: any[] = json.referrals || [];

                        // Match logic: strictly list-based to match sales leaderboard
                        setReferredUsers(uniqueRefs);
                        setReferredCount(uniqueRefs.length);

                        const liveAssetsSum = uniqueRefs.reduce(
                            (acc: number, r: any) => acc + Number(r.balance_usd || (r.balance / forexRate)),
                            0
                        );
                        setReferredTotalCapital(liveAssetsSum);
                    } catch (err) {
                        console.error('[UserProvider] fetchReferrals error:', err);
                        setReferredUsers([]);
                        setReferredCount(0);
                        setReferredTotalCapital(0);
                    }
                };
                
                await fetchReferrals();

                // 5. Fetch Withdrawal Methods
                const { data: wMethods } = await supabase
                    .from('withdrawal_methods')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false });
                
                if (wMethods) setWithdrawalMethods(wMethods);

                // 6. Fetch Fund Accounts assigned to this user
                const { data: memberRows } = await supabase
                    .from('fund_account_members')
                    .select('*, fund_accounts(*)')
                    .eq('user_id', user.id);

                if (memberRows && memberRows.length > 0) {
                    const faIds = memberRows.map((m: any) => m.fund_account_id);

                    const perfRows = await fetchAll<any>((from, to) => supabase
                        .from('fund_account_performance')
                        .select('id, fund_account_id, snapshot_date, snapshot_type, opening_capital, closing_capital, gain_loss_amount, gain_loss_percent, notes')
                        .in('fund_account_id', faIds)
                        .not('is_deleted', 'is', true)
                        .order('snapshot_date', { ascending: false }).order('id')
                        .range(from, to));

                    const enriched = memberRows.filter((m: any) => m.fund_accounts).map((m: any) => ({
                        ...m.fund_accounts,
                        allocated_amount_usd: m.allocated_amount_usd,
                        member_id: m.id,
                        joined_at: m.joined_at,
                        performance: perfRows.filter((p: any) => p.fund_account_id === m.fund_account_id)
                    }));
                    setFundAccounts(enriched);
                } else {
                    setFundAccounts([]);
                }

                // 7. Fetch deposit-agreement signing record(s). Any row at all —
                // including the legacy 'grandfathered_v0' marker — counts as signed
                // and suppresses the prompt.
                const { data: agreementRows, error: agreementError } = await supabase
                    .from('deposit_agreements')
                    .select('agreement_version')
                    .eq('user_id', user.id)
                    .limit(1);
                if (agreementError) console.error("[UserProvider] agreements:", agreementError);
                else setHasSignedAnyDepositAgreement(agreementRows.length > 0);
            }

        } catch (error) {
            console.error("Error fetching user dashboard data:", error);
            setFailed(true);
            notify(inLang("Could not load your account. Please refresh the page.", "无法加载您的户口资料，请刷新页面。"));
        } finally {
            setLoading(false);
        }
    }, [user?.id, forexRate, withdrawalRate]);

    useEffect(() => {
        fetchData();

        if (!user?.id) return;

        // Real-time listeners
        const profileChannel = supabase
            .channel(`user-profile-${user.id}`) // AuthProvider already owns profile-updates-*
            .on('postgres_changes', { 
                event: '*', 
                schema: 'public', 
                table: 'profiles', 
                filter: `id=eq.${user.id}` 
            }, () => {
                fetchData();
            })
            .subscribe();

        const txChannel = supabase
            .channel(`tx-updates-${user.id}`)
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'transactions',
                filter: `user_id=eq.${user.id}`
            }, () => {
                fetchData();
            })
            .subscribe();

        const agreementChannel = supabase
            .channel(`deposit-agreement-${user.id}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'deposit_agreements',
                filter: `user_id=eq.${user.id}`
            }, () => {
                setHasSignedAnyDepositAgreement(true);
            })
            .subscribe();

        return () => {
            supabase.removeChannel(profileChannel);
            supabase.removeChannel(txChannel);
            supabase.removeChannel(agreementChannel);
        };
    }, [user?.id, fetchData]);

    const requiresDepositAgreement = hasCompletedDeposit && !hasSignedAnyDepositAgreement;

    return (
        <UserContext.Provider value={{ 
            userProfile,
            transactions, 
            dividendHistory, 
            referredUsers, 
            referredCount, 
            referredTotalCapital,
            withdrawalMethods,
            fundAccounts,
            loading,
            requiresDepositAgreement,
            refreshData: fetchData
        }}>
            {failed && !userProfile ? (
                <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center text-sm text-gray-700">
                    <p>{inLang("Could not load your account.", "无法加载您的户口资料。")}</p>
                    <button type="button" onClick={() => window.location.reload()} className="nav-press min-h-11 rounded-lg bg-gv-gold px-4 text-xs font-semibold text-white hover:bg-gv-gold/90">{inLang("Refresh", "刷新")}</button>
                </div>
            ) : children}
        </UserContext.Provider>
    );
}

export const useUser = () => {
    const context = useContext(UserContext);
    if (context === undefined) {
        throw new Error("useUser must be used within a UserProvider");
    }
    return context;
};
