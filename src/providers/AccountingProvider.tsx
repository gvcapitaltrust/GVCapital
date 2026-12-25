"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { fetchAll } from "@/lib/fetchAll";
import { balancesOf, balanceSheetOf, incomeOf, inPeriod, type BookAccount, type BookBalance, type Period } from "@/lib/books";
import { isCapitalWithdrawal, isEarning, withdrawalBreakdown } from "@/lib/ledger";
import { inLang, notify } from "@/components/Feedback";

// ─── Chart of Accounts ───────────────────────────────────────────────────────
export type Account = BookAccount;

export const CHART_OF_ACCOUNTS: Account[] = [
    // Assets (1000s)
    { code: "1000", name: "Cash & Bank (USD)", type: "Asset", normalBalance: "Debit" },
    { code: "1010", name: "Cash & Bank (MYR)", type: "Asset", normalBalance: "Debit" },
    { code: "1100", name: "Client Trust Accounts", type: "Asset", normalBalance: "Debit" },
    { code: "1200", name: "Accounts Receivable", type: "Asset", normalBalance: "Debit" },
    { code: "1300", name: "Forex Trading Account", type: "Asset", normalBalance: "Debit" },
    { code: "1310", name: "Stock Trading Account", type: "Asset", normalBalance: "Debit" },
    { code: "1320", name: "Other Investment Accounts", type: "Asset", normalBalance: "Debit" },
    // Liabilities (2000s)
    { code: "2000", name: "Client Deposits Payable", type: "Liability", normalBalance: "Credit" },
    { code: "2100", name: "Dividends Payable", type: "Liability", normalBalance: "Credit" },
    { code: "2200", name: "Withdrawals Payable", type: "Liability", normalBalance: "Credit" },
    { code: "2300", name: "Pending Deposits (Unverified)", type: "Liability", normalBalance: "Credit" },
    // Equity (3000s)
    { code: "3000", name: "Retained Earnings", type: "Equity", normalBalance: "Credit" },
    { code: "3100", name: "Owner's Capital", type: "Equity", normalBalance: "Credit" },
    // Revenue (4000s)
    { code: "4000", name: "Forex Spread Revenue (Deposit)", type: "Revenue", normalBalance: "Credit" },
    { code: "4010", name: "Forex Spread Revenue (Withdrawal)", type: "Revenue", normalBalance: "Credit" },
    { code: "4100", name: "Early Withdrawal Penalty Income", type: "Revenue", normalBalance: "Credit" },
    { code: "4200", name: "Management Fee Income", type: "Revenue", normalBalance: "Credit" },
    { code: "4300", name: "Forex Trading Gains", type: "Revenue", normalBalance: "Credit" },
    { code: "4310", name: "Stock Capital Gains", type: "Revenue", normalBalance: "Credit" },
    { code: "4320", name: "Other Investment Gains", type: "Revenue", normalBalance: "Credit" },
    // Expenses (5000s)
    { code: "5000", name: "Dividend Distributions", type: "Expense", normalBalance: "Debit" },
    { code: "5100", name: "Bonus Distributions", type: "Expense", normalBalance: "Debit" },
    { code: "5200", name: "Operating Expenses", type: "Expense", normalBalance: "Debit" },
    { code: "5300", name: "Forex Trading Losses", type: "Expense", normalBalance: "Debit" },
    { code: "5310", name: "Stock Capital Losses", type: "Expense", normalBalance: "Debit" },
    { code: "5320", name: "Other Investment Losses", type: "Expense", normalBalance: "Debit" },
];

// ─── Journal Entry Types ─────────────────────────────────────────────────────
export interface JournalLine {
    accountCode: string;
    accountName: string;
    debit: number;
    credit: number;
}

export interface JournalEntry {
    id: string;
    date: string;
    refId: string;
    description: string;
    type: string;
    userId?: string;
    userName?: string;
    userEmail?: string;
    lines: JournalLine[];
    totalDebit: number;
    totalCredit: number;
    principalAmount: number;
    metadata?: any;
}

export type AccountBalance = BookBalance;
export type PeriodFilter = Period;

export type FundTransaction = {
    id: string;
    fund_type: "forex" | "stock" | "other";
    transaction_type: "allocation" | "return" | "loss" | "withdrawal" | "reallocation" | "distribution";
    amount_usd: number;
    description?: string;
    target_fund_type?: "forex" | "stock" | "other";
    created_at: string;
    metadata?: any;
};

export interface InvestmentAccountSummary {
    fundType: string;
    label: string;
    accountCode: string;
    totalAllocated: number;
    totalReturns: number;
    totalLosses: number;
    totalWithdrawn: number;
    currentBalance: number;
    roi: number;
    transactions: FundTransaction[];
}

// ─── Context Type ────────────────────────────────────────────────────────────
interface AccountingContextType {
    journalEntries: JournalEntry[];
    /** Every entry, whichever period is chosen; balances brought forward need the earlier ones. */
    everyEntry: JournalEntry[];
    /** Every transaction with its client's profile, oldest first. */
    transactions: any[];
    chartOfAccounts: Account[];
    trialBalance: AccountBalance[];
    profitAndLoss: ReturnType<typeof incomeOf>;
    balanceSheet: ReturnType<typeof balanceSheetOf>;
    cashFlowStatement: { operating: number; investing: number; financing: number; netCashFlow: number; details: { label: string; amount: number }[] };
    users: any[];
    fundAccounts: { name: string; totalAUM: number; userCount: number; users: any[] }[];
    unallocatedUsers: any[];
    investmentSummary: InvestmentAccountSummary[];
    fundTransactions: FundTransaction[];
    loading: boolean;
    forexRate: number;
    forexSpread: number;
    period: PeriodFilter;
    setPeriod: (p: PeriodFilter) => void;
    recordFundTransaction: (tx: Omit<FundTransaction, "id" | "created_at">) => Promise<boolean>;
    updateUserFund: (userId: string, fundName: string | null) => Promise<boolean>;
    distributeFundProfits: (fundType: string, amount: number) => Promise<boolean>;
    refreshData: () => Promise<void>;
}

const AccountingContext = createContext<AccountingContextType | undefined>(undefined);

// ─── Provider Component ──────────────────────────────────────────────────────
export function AccountingProvider({ children }: { children: React.ReactNode }) {
    const [rawTransactions, setRawTransactions] = useState<any[]>([]);
    const [rawProfiles, setRawProfiles] = useState<any[]>([]);
    const [rawFundTransactions, setRawFundTransactions] = useState<FundTransaction[]>([]);
    const [forexRate, setForexRate] = useState(4.0);
    const [forexSpread, setForexSpread] = useState(0.20);
    const [loading, setLoading] = useState(true);
    const [period, setPeriod] = useState<PeriodFilter>({ startDate: null, endDate: null, label: "All Time" });

    // ── Data Fetch ───────────────────────────────────────────────────────────
    // The page stays on screen while saved changes are read back; only the first load shows a skeleton.
    const fetchData = useCallback(async () => {
        try {
            const [txs, profiles, fundTxs, { data: settings, error: settingsError }] = await Promise.all([
                fetchAll<any>((from, to) => supabase.from("transactions").select("*")
                    .order("created_at", { ascending: true }).order("id").range(from, to)),
                fetchAll<any>((from, to) => supabase.from("profiles").select("*")
                    .order("created_at", { ascending: false }).order("id").range(from, to)),
                fetchAll<FundTransaction>((from, to) => supabase.from("fund_transactions").select("*")
                    .order("created_at", { ascending: true }).order("id").range(from, to)),
                supabase.from("platform_settings").select("key, value").in("key", ["usd_to_myr_rate", "forex_spread_rm"]),
            ]);
            if (settingsError) throw settingsError;
            const setting = (key: string) => settings?.find((row) => row.key === key)?.value;
            setForexRate(Number(setting("usd_to_myr_rate")) || 4.4);
            setForexSpread(Number(setting("forex_spread_rm") ?? 0.20));

            const profileById = new Map(profiles.map((p) => [p.id, p]));
            setRawTransactions(txs.map((tx) => ({ ...tx, profiles: profileById.get(tx.user_id) ?? null })));
            setRawProfiles(profiles);
            setRawFundTransactions(fundTxs);
        } catch (err) {
            console.error("[ACCOUNTING] Fetch error:", err);
            notify(inLang("Could not load accounting data. Refresh the page to try again.", "无法加载会计数据，请刷新页面重试。"));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchData(); }, [fetchData]);

    // ── Double-Entry Engine: Transform Transactions → Journal Entries ─────
    const journalEntries = useMemo<JournalEntry[]>(() => {
        const entries: JournalEntry[] = [];
        const marketRate = forexRate;
        const depRate = marketRate + forexSpread;
        const wdlRate = marketRate - forexSpread;

        rawTransactions.forEach(tx => {
            const type = (tx.type || "").toLowerCase();
            const status = tx.status || "";
            const amountUSD = Math.abs(Number(tx.original_currency_amount ?? (Number(tx.amount || 0) / forexRate)));
            const userName = tx.profiles?.full_name || tx.profiles?.username || "Unknown";
            const userEmail = tx.profiles?.email || "";
            const refId = tx.ref_id || tx.id?.substring(0, 8) || "";
            const date = tx.created_at;
            const category = (tx.metadata?.adjustment_category || "").toLowerCase();
            const isDecrease = tx.metadata?.adjustment_type === "Decrease";

            if (amountUSD === 0) return;

            // ── DEPOSIT ──────────────────────────────────────────────────
            // Older versions saved dividends as deposits; the client's balance counts them as dividends.
            const earning = isEarning(tx);
            const bonus = earning && (type === "bonus" || category === "bonus");
            if (type === "deposit" && !earning) {
                if (status === "Pending") {
                    entries.push({
                        id: `${tx.id}-pending`,
                        date,
                        refId,
                        description: `Deposit received (pending verification) — ${userName}`,
                        type: "Deposit (Pending)",
                        userId: tx.user_id,
                        userName,
                        userEmail,
                        principalAmount: amountUSD,
                        lines: [
                            { accountCode: "1200", accountName: "Accounts Receivable", debit: amountUSD, credit: 0 },
                            { accountCode: "2300", accountName: "Pending Deposits (Unverified)", debit: 0, credit: amountUSD },
                        ],
                        totalDebit: amountUSD,
                        totalCredit: amountUSD,
                        metadata: tx.metadata,
                    });
                } else if (["Approved", "Completed"].includes(status)) {
                    // Forex Spread on Deposit: Client pays depRate (e.g. 4.2), market is marketRate (e.g. 4.0)
                    // Spread per USD = RM 0.20. In USD terms (market value): 0.20 / marketRate
                    const spreadInRMPerUSD = Math.max(0, depRate - marketRate);
                    const depositSpreadUSD = amountUSD * spreadInRMPerUSD / marketRate;
                    const netCashUSD = amountUSD + depositSpreadUSD; 

                    entries.push({
                        id: `${tx.id}-approved`,
                        date,
                        refId,
                        description: `Deposit approved and credited — ${userName}`,
                        type: "Deposit (Approved)",
                        userId: tx.user_id,
                        userName,
                        userEmail,
                        principalAmount: amountUSD,
                        lines: [
                            { accountCode: "1000", accountName: "Cash & Bank (USD)", debit: netCashUSD, credit: 0 },
                            { accountCode: "2000", accountName: "Client Deposits Payable", debit: 0, credit: amountUSD },
                            { accountCode: "4000", accountName: "Forex Spread Revenue (Deposit)", debit: 0, credit: depositSpreadUSD },
                        ],
                        totalDebit: netCashUSD,
                        totalCredit: amountUSD + depositSpreadUSD,
                        metadata: tx.metadata,
                    });
                }
                // Rejected deposits: no entry. The pending one is no longer generated either.
            }

            // ── WITHDRAWAL ───────────────────────────────────────────────
            if (type === "withdrawal") {
                const { penaltyUSD, netUSD: payoutUSD } = withdrawalBreakdown(tx, marketRate);
                const isDividendPayout = !isCapitalWithdrawal(tx);

                // Money removed by an admin adjustment
                if (status === "Approved" && isDecrease && isDividendPayout) {
                    entries.push({
                        id: `${tx.id}-adjustment`,
                        date,
                        refId,
                        description: `Dividends reduced by adjustment — ${userName}`,
                        type: "Dividend",
                        userId: tx.user_id,
                        userName,
                        userEmail,
                        principalAmount: amountUSD,
                        lines: [
                            { accountCode: "2100", accountName: "Dividends Payable", debit: amountUSD, credit: 0 },
                            { accountCode: "5000", accountName: "Dividend Distributions", debit: 0, credit: amountUSD },
                        ],
                        totalDebit: amountUSD,
                        totalCredit: amountUSD,
                        metadata: tx.metadata,
                    });
                } else if (status === "Approved" && isDecrease) {
                    entries.push({
                        id: `${tx.id}-adjustment`,
                        date,
                        refId,
                        description: `Capital reduced by adjustment — ${userName}`,
                        type: "Capital Adjustment",
                        userId: tx.user_id,
                        userName,
                        userEmail,
                        principalAmount: amountUSD,
                        lines: [
                            { accountCode: "2000", accountName: "Client Deposits Payable", debit: amountUSD, credit: 0 },
                            { accountCode: "1000", accountName: "Cash & Bank (USD)", debit: 0, credit: amountUSD },
                        ],
                        totalDebit: amountUSD,
                        totalCredit: amountUSD,
                        metadata: tx.metadata,
                    });
                }

                // Withdrawal spread: client gets wdlRate (e.g. 3.8), market is marketRate (e.g. 4.0)
                // Profit per USD = RM 0.20. Market value in USD = 0.20 / marketRate
                const spreadInRMPerUSD = Math.max(0, marketRate - wdlRate);
                const withdrawalSpreadUSD = payoutUSD * spreadInRMPerUSD / marketRate;

                // ── Stage 1: Request (Always move to Withdrawals Payable)
                if (["Pending", "Pending Release", "Completed"].includes(status)) {
                    entries.push({
                        id: `${tx.id}-request`,
                        date,
                        refId,
                        description: `Withdrawal request submitted — ${userName}`,
                        type: "Withdrawal (Request)",
                        userId: tx.user_id,
                        userName,
                        userEmail,
                        principalAmount: amountUSD,
                        lines: [
                            isDividendPayout
                                ? { accountCode: "2100", accountName: "Dividends Payable", debit: amountUSD, credit: 0 }
                                : { accountCode: "2000", accountName: "Client Deposits Payable", debit: amountUSD, credit: 0 },
                            { accountCode: "2200", accountName: "Withdrawals Payable", debit: 0, credit: amountUSD },
                        ],
                        totalDebit: amountUSD,
                        totalCredit: amountUSD,
                        metadata: tx.metadata,
                    });
                }

                // ── Stage 2: Payout (Only when actually released/completed)
                if (status === "Completed") {
                    const lines: JournalLine[] = [
                        { accountCode: "2200", accountName: "Withdrawals Payable", debit: amountUSD, credit: 0 },
                        { accountCode: "1000", accountName: "Cash & Bank (USD)", debit: 0, credit: payoutUSD },
                    ];
                    if (penaltyUSD > 0) {
                        lines.push({ accountCode: "4100", accountName: "Early Withdrawal Penalty Income", debit: 0, credit: penaltyUSD });
                    }
                    if (withdrawalSpreadUSD > 0) {
                        lines.push({ accountCode: "4010", accountName: "Forex Spread Revenue (Withdrawal)", debit: 0, credit: withdrawalSpreadUSD });
                    }
                    
                    const totalCr = lines.reduce((s, l) => s + l.credit, 0);
                    const diff = amountUSD - totalCr;
                    if (Math.abs(diff) > 0.001) {
                        lines[1].credit = Math.max(0, lines[1].credit + diff);
                    }

                    entries.push({
                        id: `${tx.id}-payout`,
                        date,
                        refId,
                        description: `Withdrawal payout released${penaltyUSD > 0 ? " (with penalty)" : ""} — ${userName}`,
                        type: "Withdrawal (Payout)",
                        userId: tx.user_id,
                        userName,
                        userEmail,
                        principalAmount: amountUSD,
                        lines,
                        totalDebit: amountUSD,
                        totalCredit: lines.reduce((s, l) => s + l.credit, 0),
                        metadata: tx.metadata,
                    });
                }
            }

            // ── DIVIDEND ─────────────────────────────────────────────────
            if (earning && !bonus) {
                if (["Approved", "Completed"].includes(status)) {
                    entries.push({
                        id: `${tx.id}-dividend`,
                        date,
                        refId,
                        description: `Dividend distributed — ${userName}`,
                        type: "Dividend",
                        userId: tx.user_id,
                        userName,
                        userEmail,
                        principalAmount: amountUSD,
                        lines: [
                            { accountCode: "5000", accountName: "Dividend Distributions", debit: isDecrease ? 0 : amountUSD, credit: isDecrease ? amountUSD : 0 },
                            { accountCode: "2100", accountName: "Dividends Payable", debit: isDecrease ? amountUSD : 0, credit: isDecrease ? 0 : amountUSD },
                        ],
                        totalDebit: amountUSD,
                        totalCredit: amountUSD,
                        metadata: tx.metadata,
                    });
                }
            }

            // ── BONUS ────────────────────────────────────────────────────
            if (bonus) {
                if (["Approved", "Completed"].includes(status)) {
                    entries.push({
                        id: `${tx.id}-bonus`,
                        date,
                        refId,
                        description: `Bonus awarded — ${userName}`,
                        type: "Bonus",
                        userId: tx.user_id,
                        userName,
                        userEmail,
                        principalAmount: amountUSD,
                        lines: [
                            { accountCode: "5100", accountName: "Bonus Distributions", debit: isDecrease ? 0 : amountUSD, credit: isDecrease ? amountUSD : 0 },
                            { accountCode: "2100", accountName: "Dividends Payable", debit: isDecrease ? amountUSD : 0, credit: isDecrease ? 0 : amountUSD },
                        ],
                        totalDebit: amountUSD,
                        totalCredit: amountUSD,
                        metadata: tx.metadata,
                    });
                }
            }

            // ── PENALTY (standalone) ─────────────────────────────────────
            if (type === "penalty") {
                if (["Approved", "Completed"].includes(status)) {
                    entries.push({
                        id: `${tx.id}-penalty`,
                        date,
                        refId,
                        description: `Withdrawal penalty applied — ${userName}`,
                        type: "Penalty",
                        userId: tx.user_id,
                        userName,
                        userEmail,
                        principalAmount: amountUSD,
                        lines: [
                            { accountCode: "2000", accountName: "Client Deposits Payable", debit: amountUSD, credit: 0 },
                            { accountCode: "4100", accountName: "Early Withdrawal Penalty Income", debit: 0, credit: amountUSD },
                        ],
                        totalDebit: amountUSD,
                        totalCredit: amountUSD,
                        metadata: tx.metadata,
                    });
                }
            }
        });

        return entries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [rawTransactions, forexRate, forexSpread]);

    // ── Fund Transaction Journal Entries ──────────────────────────────────
    const fundJournalEntries = useMemo<JournalEntry[]>(() => {
        const FUND_ACCOUNT_MAP: Record<string, { code: string; name: string; gainCode: string; gainName: string; lossCode: string; lossName: string }> = {
            forex: { code: "1300", name: "Forex Trading Account", gainCode: "4300", gainName: "Forex Trading Gains", lossCode: "5300", lossName: "Forex Trading Losses" },
            stock: { code: "1310", name: "Stock Trading Account", gainCode: "4310", gainName: "Stock Capital Gains", lossCode: "5310", lossName: "Stock Capital Losses" },
            other: { code: "1320", name: "Other Investment Accounts", gainCode: "4320", gainName: "Other Investment Gains", lossCode: "5320", lossName: "Other Investment Losses" },
        };
        const entries: JournalEntry[] = [];
        rawFundTransactions.forEach(ft => {
            const acc = FUND_ACCOUNT_MAP[ft.fund_type] || FUND_ACCOUNT_MAP.other;
            const amt = Number(ft.amount_usd);
            const desc = ft.description || `${ft.transaction_type} — ${ft.fund_type}`;
            const refId = ft.id.substring(0, 8);
            if (ft.transaction_type === "allocation") {
                entries.push({ id: `fund-${ft.id}`, date: ft.created_at, refId, description: `Capital allocated to ${acc.name} — ${desc}`, type: "Fund Allocation", principalAmount: amt, lines: [
                    { accountCode: acc.code, accountName: acc.name, debit: amt, credit: 0 },
                    { accountCode: "1000", accountName: "Cash & Bank (USD)", debit: 0, credit: amt },
                ], totalDebit: amt, totalCredit: amt, metadata: ft.metadata });
            } else if (ft.transaction_type === "return") {
                entries.push({ id: `fund-${ft.id}`, date: ft.created_at, refId, description: `Investment return — ${desc}`, type: "Investment Return", principalAmount: amt, lines: [
                    { accountCode: acc.code, accountName: acc.name, debit: amt, credit: 0 },
                    { accountCode: acc.gainCode, accountName: acc.gainName, debit: 0, credit: amt },
                ], totalDebit: amt, totalCredit: amt, metadata: ft.metadata });
            } else if (ft.transaction_type === "loss") {
                entries.push({ id: `fund-${ft.id}`, date: ft.created_at, refId, description: `Investment loss — ${desc}`, type: "Investment Loss", principalAmount: amt, lines: [
                    { accountCode: acc.lossCode, accountName: acc.lossName, debit: amt, credit: 0 },
                    { accountCode: acc.code, accountName: acc.name, debit: 0, credit: amt },
                ], totalDebit: amt, totalCredit: amt, metadata: ft.metadata });
            } else if (ft.transaction_type === "withdrawal" || ft.transaction_type === "distribution") {
                entries.push({ id: `fund-${ft.id}`, date: ft.created_at, refId, description: `${ft.transaction_type === "distribution" ? "Profit distribution withdrawal" : "Capital withdrawal"} from ${acc.name} — ${desc}`, type: "Fund Withdrawal", principalAmount: amt, lines: [
                    { accountCode: "1000", accountName: "Cash & Bank (USD)", debit: amt, credit: 0 },
                    { accountCode: acc.code, accountName: acc.name, debit: 0, credit: amt },
                ], totalDebit: amt, totalCredit: amt, metadata: ft.metadata });
            } else if (ft.transaction_type === "reallocation" && ft.target_fund_type) {
                const tgt = FUND_ACCOUNT_MAP[ft.target_fund_type] || FUND_ACCOUNT_MAP.other;
                entries.push({ id: `fund-${ft.id}`, date: ft.created_at, refId, description: `Reallocation: ${acc.name} → ${tgt.name} — ${desc}`, type: "Fund Reallocation", principalAmount: amt, lines: [
                    { accountCode: tgt.code, accountName: tgt.name, debit: amt, credit: 0 },
                    { accountCode: acc.code, accountName: acc.name, debit: 0, credit: amt },
                ], totalDebit: amt, totalCredit: amt, metadata: ft.metadata });
            }
        });
        return entries;
    }, [rawFundTransactions]);

    // ── Merge all journal entries ─────────────────────────────────────────
    const everyEntry = useMemo(() => {
        return [...journalEntries, ...fundJournalEntries].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [journalEntries, fundJournalEntries]);
    const allJournalEntries = useMemo(() => everyEntry.filter((e) => inPeriod(e, period)), [everyEntry, period]);

    // ── Trial Balance, Profit & Loss, Balance Sheet ──────────────────────
    const trialBalance = useMemo(() => balancesOf(CHART_OF_ACCOUNTS, allJournalEntries), [allJournalEntries]);
    const profitAndLoss = useMemo(() => incomeOf(trialBalance), [trialBalance]);
    const balanceSheet = useMemo(() => balanceSheetOf(CHART_OF_ACCOUNTS, everyEntry, period), [everyEntry, period]);

    // ── Cash Flow Statement ──────────────────────────────────────────────
    const cashFlowStatement = useMemo(() => {
        // Only entries that move cash count, so the total equals the change in account 1000.
        const flow = { deposits: 0, withdrawals: 0, dividends: 0, funds: 0 };
        allJournalEntries.forEach(entry => {
            const cash = entry.lines
                .filter(l => l.accountCode === "1000")
                .reduce((sum, l) => sum + l.debit - l.credit, 0);
            if (entry.id.startsWith("fund-")) flow.funds += cash;
            else if (entry.type === "Deposit (Approved)") flow.deposits += cash;
            else if (entry.metadata?.withdrawal_source === "Dividends") flow.dividends += cash;
            else flow.withdrawals += cash;
        });

        const operating = flow.dividends;
        const investing = flow.funds;
        const financing = flow.deposits + flow.withdrawals;
        return {
            operating,
            investing,
            financing,
            netCashFlow: operating + investing + financing,
            details: [
                { label: "Client deposits received", amount: flow.deposits },
                { label: "Client withdrawals paid", amount: flow.withdrawals },
            ],
        };
    }, [allJournalEntries]);

    // ── Users (enriched with accounting data) ────────────────────────────
    const users = useMemo(() => {
        return rawProfiles.map(p => {
            const userEntries = allJournalEntries.filter(e => e.userId === p.id);
            const totalDeposits = userEntries.filter(e => e.type === "Deposit (Approved)").reduce((s, e) => s + e.principalAmount, 0);
            const totalWithdrawals = userEntries.filter(e => e.type === "Withdrawal (Payout)").reduce((s, e) => s + e.principalAmount, 0);
            const totalDividends = userEntries.filter(e => e.type === "Dividend").reduce((s, e) => s + (e.metadata?.adjustment_type === "Decrease" ? -1 : 1) * e.principalAmount, 0);
            const totalBonuses = userEntries.filter(e => e.type === "Bonus").reduce((s, e) => s + (e.metadata?.adjustment_type === "Decrease" ? -1 : 1) * e.principalAmount, 0);
            return {
                ...p,
                accounting: { totalDeposits, totalWithdrawals, totalDividends, totalBonuses, entryCount: userEntries.length },
            };
        });
    }, [rawProfiles, allJournalEntries]);

    // ── Fund Accounts ────────────────────────────────────────────────────
    const { fundAccounts, unallocatedUsers } = useMemo(() => {
        const fundMap: Record<string, any[]> = {};
        const unalloc: any[] = [];

        users.forEach(u => {
            if (u.dividend_fund) {
                if (!fundMap[u.dividend_fund]) fundMap[u.dividend_fund] = [];
                fundMap[u.dividend_fund].push(u);
            } else if ((u.balance_usd || 0) > 0) {
                unalloc.push(u);
            }
        });

        const funds = Object.entries(fundMap).map(([name, userList]) => ({
            name,
            totalAUM: userList.reduce((s, u) => s + (u.balance_usd || 0), 0),
            userCount: userList.length,
            users: userList,
        }));

        return { fundAccounts: funds, unallocatedUsers: unalloc };
    }, [users]);


    // ── Investment Account Summaries ──────────────────────────────────────
    const investmentSummary = useMemo<InvestmentAccountSummary[]>(() => {
        const types = ["forex", "stock", "other"] as const;
        const labels: Record<string, string> = { forex: "Forex Trading", stock: "Stock Trading", other: "Other Investments" };
        const codes: Record<string, string> = { forex: "1300", stock: "1310", other: "1320" };

        return types.map(t => {
            const txs = rawFundTransactions.filter(ft => ft.fund_type === t);
            const totalAllocated = txs.filter(ft => ft.transaction_type === "allocation").reduce((s, ft) => s + Number(ft.amount_usd), 0);
            const totalReturns = txs.filter(ft => ft.transaction_type === "return").reduce((s, ft) => s + Number(ft.amount_usd), 0);
            const totalLosses = txs.filter(ft => ft.transaction_type === "loss").reduce((s, ft) => s + Number(ft.amount_usd), 0);
            const totalWithdrawn = txs.filter(ft => ft.transaction_type === "withdrawal" || ft.transaction_type === "distribution").reduce((s, ft) => s + Number(ft.amount_usd), 0);
            // Reallocations: subtract from source
            const reallocOut = txs.filter(ft => ft.transaction_type === "reallocation").reduce((s, ft) => s + Number(ft.amount_usd), 0);
            const reallocIn = rawFundTransactions.filter(ft => ft.transaction_type === "reallocation" && ft.target_fund_type === t).reduce((s, ft) => s + Number(ft.amount_usd), 0);
            const currentBalance = totalAllocated + totalReturns - totalLosses - totalWithdrawn - reallocOut + reallocIn;
            const roi = totalAllocated > 0 ? ((totalReturns - totalLosses) / totalAllocated) * 100 : 0;
            return { fundType: t, label: labels[t], accountCode: codes[t], totalAllocated, totalReturns, totalLosses, totalWithdrawn, currentBalance, roi, transactions: txs };
        });
    }, [rawFundTransactions]);

    // ── Record Fund Transaction ───────────────────────────────────────────
    const recordFundTransaction = useCallback(async (tx: Omit<FundTransaction, "id" | "created_at">) => {
        try {
            const { error } = await supabase.from("fund_transactions").insert([tx]);
            if (error) {
                console.error("[ACCOUNTING] Error recording fund transaction:", error);
                return false;
            }
            await fetchData();
            return true;
        } catch (err) {
            console.error("[ACCOUNTING] Fatal error:", err);
            return false;
        }
    }, [fetchData]);

    const updateUserFund = useCallback(async (userId: string, fundName: string | null) => {
        try {
            const { error } = await supabase.from("profiles").update({ dividend_fund: fundName }).eq("id", userId);
            if (error) throw error;
            await fetchData();
            return true;
        } catch (err) {
            console.error("[ACCOUNTING] Error updating user fund:", err);
            return false;
        }
    }, [fetchData]);

    const distributeFundProfits = useCallback(async (fundType: string, totalAmount: number) => {
        // The fund record and every client's dividend are saved together or not at all.
        const { error } = await supabase.rpc("admin_distribute_fund", { p_fund_type: fundType, p_amount: totalAmount });
        if (error) {
            notify(error.message);
            return false;
        }
        await fetchData();
        return true;
    }, [fetchData]);

    return (
        <AccountingContext.Provider value={{
            journalEntries: allJournalEntries,
            everyEntry,
            transactions: rawTransactions,
            chartOfAccounts: CHART_OF_ACCOUNTS,
            trialBalance,
            profitAndLoss,
            balanceSheet,
            cashFlowStatement,
            users,
            fundAccounts,
            unallocatedUsers,
            investmentSummary,
            fundTransactions: rawFundTransactions,
            loading,
            forexRate,
            forexSpread,
            period,
            setPeriod,
            recordFundTransaction,
            updateUserFund,
            distributeFundProfits,
            refreshData: fetchData,
        }}>
            {children}
        </AccountingContext.Provider>
    );
}

export const useAccounting = () => {
    const context = useContext(AccountingContext);
    if (!context) throw new Error("useAccounting must be used within AccountingProvider");
    return context;
};
