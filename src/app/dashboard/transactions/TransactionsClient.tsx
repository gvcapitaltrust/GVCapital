"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, Download, FileText, FilterX, SlidersHorizontal, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import { statusLabel } from "@/components/StatusBadge";
import { formatDateTime } from "@/lib/dateUtils";
import { groupByMonth, inAndOut, isMoneyOut } from "@/lib/txDisplay";
import { useSettings } from "@/providers/SettingsProvider";
import { useUser } from "@/providers/UserProvider";
import TxLine from "../TxLine";
import { usd } from "../usd";
import { statementPdf } from "./statementPdf";
import TransactionDetails, { type ClientTx } from "./TransactionDetails";

const TYPES: Record<string, [en: string, zh: string]> = {
    all: ["All", "全部"],
    deposit: ["Deposits", "存款"],
    withdrawal: ["Withdrawals", "提款"],
    earning: ["Dividends & bonuses", "股息与奖金"],
    bonus: ["Bonuses only", "仅奖金"],
};
const NO_FILTERS = { type: "all", status: "all", start: "", end: "" };

function matchesType(tx: ClientTx, filter: string) {
    const type = tx.type?.toLowerCase() ?? "";
    const category = tx.metadata?.adjustment_category;
    const isBonus = category === "Bonus" || type.includes("bonus");
    if (filter === "bonus") return isBonus;
    if (filter === "earning") return isBonus || category === "Dividend" || type.includes("dividend");
    return filter === "all" || type === filter;
}

export default function TransactionsClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const router = useRouter();
    const { userProfile: user, transactions } = useUser();
    const { forexRate } = useSettings();
    const [filters, setFilters] = useState(NO_FILTERS);
    const [moreOpen, setMoreOpen] = useState(false);
    const [selected, setSelected] = useState<ClientTx | null>(null);
    const [statement, setStatement] = useState<{ url: string; month: Date } | null>(null);

    const set = (change: Partial<typeof NO_FILTERS>) => setFilters({ ...filters, ...change });
    const isFiltered = Object.values(filters).join() !== Object.values(NO_FILTERS).join();
    const isMoreActive = filters.status !== "all" || !!filters.start || !!filters.end;

    const shows = (tx: ClientTx) => {
        const date = new Date(tx.created_at || tx.transfer_date || 0);
        return matchesType(tx, filters.type)
            && (filters.status === "all" || tx.status === filters.status)
            && (!filters.start || date >= new Date(`${filters.start}T00:00:00`))
            && (!filters.end || date <= new Date(`${filters.end}T23:59:59.999`));
    };
    const shown = (transactions as ClientTx[]).filter(shows);
    const total = inAndOut(shown, forexRate);
    const totalUSD = total.inUSD - total.outUSD;
    // A month without transactions still has a statement.
    const months = groupByMonth(transactions as ClientTx[], forexRate)
        .map((m) => { const rows = m.rows.filter(shows); return { ...m, rows, ...inAndOut(rows, forexRate) }; })
        .filter((m) => !isFiltered || m.rows.length > 0);
    const { pageRows, pager } = usePaged(months, lang, 6);

    if (!user) return <PageSkeleton />;

    const now = new Date();
    const isCurrent = (month: Date) => month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
    const monthLabel = (month: Date) => month.toLocaleDateString(zh ? "zh-CN" : "en-GB", { month: "long", year: "numeric" });

    const openStatement = (month: Date) =>
        setStatement({ month, url: statementPdf(user.full_name || user.username, Number(user.balance_usd || 0), transactions, forexRate, month) });
    const closeStatement = () => {
        if (statement) URL.revokeObjectURL(statement.url);
        setStatement(null);
    };

    return (
        <div className="mx-auto max-w-4xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button type="button" aria-label="Back / 返回" onClick={() => router.push(`/dashboard?lang=${lang}`)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9">
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "交易记录与结单" : "History & Statements"}</h1>
                <InfoTip text={zh ? "您的存款、提款、股息与奖金。每个月份都可查看结单，并下载为 PDF。" : "Your deposits, withdrawals, dividends and bonuses. Each month has a statement that you can view and download as a PDF."} />
            </div>

            <div className="flex items-start gap-2">
                <div role="group" aria-label={zh ? "类型" : "Type"} className="flex flex-1 flex-wrap gap-2">
                    {Object.entries(TYPES).map(([id, label]) => (
                        <button key={id} type="button" aria-pressed={filters.type === id} onClick={() => set({ type: id })} className={`nav-press min-h-11 rounded-full border px-3 font-semibold lg:min-h-8 ${filters.type === id ? "border-gv-gold bg-gv-gold text-white" : "border-gray-300 bg-white text-gray-700 hover:border-gv-gold/50"}`}>{label[zh ? 1 : 0]}</button>
                    ))}
                </div>
                <span className="relative">
                    <IconButton icon={SlidersHorizontal} label={zh ? "状态与日期" : "Status and dates"} aria-expanded={moreOpen} aria-controls="more-filters" onClick={() => setMoreOpen(!moreOpen)} />
                    {isMoreActive && <span aria-hidden className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-gv-gold" />}
                </span>
            </div>

            {moreOpen && (
                <div id="more-filters" className="grid gap-3 rounded-2xl border border-gray-200 bg-white p-3 animate-in fade-in slide-in-from-top-1 duration-200 sm:grid-cols-3">
                    <label className="block">{zh ? "状态" : "Status"}
                        <select value={filters.status} onChange={(e) => set({ status: e.target.value })} className="mt-1 w-full">
                            <option value="all">{zh ? "全部" : "All"}</option>
                            {["Pending", "Pending Release", "Approved", "Completed", "Rejected"].map((s) => <option key={s} value={s}>{statusLabel(s, lang)}</option>)}
                        </select>
                    </label>
                    <label className="block">{zh ? "从" : "From"}<input type="date" value={filters.start} max={filters.end || undefined} onChange={(e) => set({ start: e.target.value })} className="mt-1 w-full" /></label>
                    <label className="block">{zh ? "至" : "To"}<input type="date" value={filters.end} min={filters.start || undefined} onChange={(e) => set({ end: e.target.value })} className="mt-1 w-full" /></label>
                </div>
            )}

            {transactions.length > 0 && (
                <div className="flex min-h-11 items-center gap-2 lg:min-h-8" aria-live="polite">
                    <span>{zh ? "所示总额" : "Total shown"}</span>
                    <InfoTip text={zh ? "收入减去支出。不包括待处理的存款和已拒绝的交易。" : "Money in, less money out. Pending deposits and rejected transactions are not counted."} />
                    <span className="text-sm font-semibold tabular-nums text-gray-900">{totalUSD < 0 ? "-" : "+"}{usd(Math.abs(totalUSD))}</span>
                    {isFiltered && <span className="ml-auto"><IconButton icon={FilterX} label={zh ? "清除筛选" : "Clear filters"} onClick={() => setFilters(NO_FILTERS)} /></span>}
                </div>
            )}

            {months.length === 0 && (
                <p className="rounded-2xl border border-gray-200 bg-white px-3 py-10 text-center">{isFiltered && transactions.length > 0 ? (zh ? "没有符合筛选条件的交易。" : "No transactions match these filters.") : (zh ? "暂无交易。" : "No transactions yet.")}</p>
            )}

            {pageRows.map(({ month, rows, inUSD, outUSD }) => (
                <section key={month.getTime()} aria-label={monthLabel(month)} className="rounded-2xl border border-gray-200 bg-white p-3 sm:px-4">
                    <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <h2 className="text-sm font-semibold text-gray-900">{monthLabel(month)}{isCurrent(month) && <span className="ml-2 text-xs font-normal text-gray-600">{zh ? "截至今日" : "To date"}</span>}</h2>
                            <p className="mt-0.5 flex flex-wrap gap-x-3 tabular-nums">
                                <span className="text-emerald-800">{zh ? "收入" : "In"} {usd(inUSD)}</span>
                                <span className="text-amber-800">{zh ? "支出" : "Out"} {usd(outUSD)}</span>
                            </p>
                        </div>
                        <button type="button" onClick={() => openStatement(month)} aria-label={`${zh ? "查看结单" : "View statement"}, ${monthLabel(month)}`} className="nav-press flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 font-semibold text-gray-700 hover:border-gv-gold/50 hover:text-gv-gold lg:min-h-8">
                            <FileText aria-hidden className="h-4 w-4" />{zh ? "结单" : "Statement"}
                        </button>
                    </div>
                    {rows.length === 0 ? <p className="mt-2 border-t border-gray-100 pt-2">{zh ? "本月没有交易。" : "No transactions this month."}</p> : (
                        <ul className="mt-2 divide-y divide-gray-100 border-t border-gray-100">
                            {rows.map((tx) => (
                                <li key={tx.id}>
                                    <button type="button" onClick={() => setSelected(tx)} className="group -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-gray-50">
                                        <TxLine tx={tx} date={formatDateTime(tx.created_at || tx.transfer_date || "")} forexRate={forexRate} lang={lang}
                                            iconClassName={isMoneyOut(tx) ? "bg-amber-50 text-amber-800" : tx.type === "Deposit" ? "bg-emerald-50 text-emerald-800" : undefined} />
                                        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            ))}
            {pager}

            {selected && <TransactionDetails tx={selected} forexRate={forexRate} lang={lang} onClose={() => setSelected(null)} />}

            {statement && (
                <Dialog label={zh ? "每月结单" : "Monthly statement"} onClose={closeStatement}>
                    <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white text-xs text-gray-600 animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center gap-2 border-b border-gray-200 p-3 sm:px-4">
                            <div className="min-w-0 flex-1">
                                <h2 className="text-sm font-semibold text-gray-900">{zh ? "每月结单" : "Monthly statement"}</h2>
                                <p>{monthLabel(statement.month)}</p>
                            </div>
                            <a href={statement.url} download={`GV_Capital_Statement_${statement.month.getFullYear()}-${String(statement.month.getMonth() + 1).padStart(2, "0")}.pdf`} className="nav-press flex min-h-11 items-center gap-1.5 rounded-lg bg-gv-gold px-3 font-semibold text-white hover:bg-gv-gold/90 lg:min-h-8"><Download aria-hidden className="h-4 w-4" />PDF</a>
                            <IconButton icon={X} label={zh ? "关闭" : "Close"} onClick={closeStatement} />
                        </div>
                        {/* Most phones cannot show a PDF inside a page. */}
                        {navigator.pdfViewerEnabled === false
                            ? <p className="flex flex-1 items-center justify-center bg-gray-50 p-4 text-center">{zh ? "此浏览器无法预览 PDF。请点击上方的 PDF 按钮下载结单。" : "This browser cannot preview a PDF. Use the PDF button above to download your statement."}</p>
                            : <iframe src={statement.url} className="w-full flex-1 bg-gray-100" title={zh ? "每月结单" : "Monthly statement"} />}
                    </div>
                </Dialog>
            )}
        </div>
    );
}
