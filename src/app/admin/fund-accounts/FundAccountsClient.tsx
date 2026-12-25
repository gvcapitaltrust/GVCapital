"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, ListFilter, Pencil, Plus, Search, Users, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { useIsWide } from "@/components/ReviewLayout";
import { formatDate } from "@/lib/dateUtils";
import { isWeekend, localToday, money, monthCells, monthDays, percent, shiftMonth, signed } from "@/lib/fundCalendar";
import { useAdmin } from "@/providers/AdminProvider";
import FundClients from "./FundClients";
import FundForm from "./FundForm";
import { gainText, ResultCard, ResultForm } from "./ResultPanel";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

const compact = (n: number) => `${n < 0 ? "-" : "+"}${Math.abs(n).toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 })}`;

export default function FundAccountsClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const router = useRouter();
    const isWide = useIsWide();
    const { fundAccounts, fundAccountMembers, fundAccountPerformance, loading } = useAdmin();
    const today = localToday();

    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("all");
    const [fundId, setFundId] = useState<string | null>(null);
    const [month, setMonth] = useState(today.slice(0, 7));
    /** The open day ("2026-12-23"), or the month ("2026-12") for its monthly result. */
    const [picked, setPicked] = useState<string | null>(null);
    const [form, setForm] = useState<Row | "new" | null>(null);
    const [isOpen, setIsOpen] = useState(false); // phone and tablet only
    const [dialog, setDialog] = useState<"new" | "edit" | "clients" | null>(null);

    const t = zh ? {
        title: "基金户口", tip: "设立基金、加入客户，并记录每日或每月表现。", newFund: "新增基金", search: "按名称或代码搜索基金", filter: "基金状态",
        all: "全部状态", active: "运作中", inactive: "已停用", none: "找不到基金。", editFund: "编辑基金", clients: "基金客户", current: "目前总值", start: "起始总值", since: "成立日期",
        prev: "上个月", next: "下个月", add: "新增表现记录", daily: "本月每日盈亏合计", monthly: "每月表现", addMonthly: "新增每月表现", details: "基金表现", noResult: "无记录",
        days: ["一", "二", "三", "四", "五", "六", "日"], count: (n: number) => `${n} 位客户`,
    } : {
        title: "Fund Accounts", tip: "Set up a fund, add clients to it and record its daily or monthly results.", newFund: "New fund", search: "Search by fund name or code", filter: "Fund status",
        all: "All statuses", active: "Active", inactive: "Inactive", none: "No funds found.", editFund: "Edit fund", clients: "Clients in this fund", current: "Current value", start: "Starting value", since: "Start date",
        prev: "Previous month", next: "Next month", add: "Add result", daily: "Daily results this month", monthly: "Monthly result", addMonthly: "Add monthly result", details: "Fund result", noResult: "No result",
        days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], count: (n: number) => `${n} ${n === 1 ? "client" : "clients"}`,
    };

    if (loading) return <PageSkeleton />;

    const query = search.trim().toLowerCase();
    const funds = fundAccounts.filter((f) =>
        [f.account_name, f.account_code].some((text) => (text || "").toLowerCase().includes(query)) && (status === "all" || (status === "active") === !!f.is_active));
    const fund = funds.find((f) => f.id === fundId) ?? funds[0];
    const resultsOf = (id: string): Row[] => fundAccountPerformance.filter((p) => p.fund_account_id === id && !p.is_deleted); // newest first

    const results = fund ? resultsOf(fund.id) : [];
    const currency: string = fund?.base_currency || "USD";
    const members = fundAccountMembers.filter((m) => m.fund_account_id === fund?.id);
    const inMonth = results.filter((r) => r.snapshot_date.startsWith(month));
    const daily = inMonth.filter((r) => r.snapshot_type === "daily");
    const monthly = inMonth.filter((r) => r.snapshot_type === "monthly");
    const total = (rows: Row[]) => rows.reduce((sum, r) => sum + Number(r.gain_loss_amount), 0);
    const weekends = daily.some((r) => isWeekend(r.snapshot_date));
    const lastDay = [today, monthDays(month).at(-1)!].sort()[0];

    const open = picked?.startsWith(month) ? picked : daily[0]?.snapshot_date ?? lastDay;
    const isMonth = open.length === 7;
    const shown = isMonth ? monthly : daily.filter((r) => r.snapshot_date === open);

    const pick = (key: string, next: Row | "new" | null = null) => { setPicked(key); setForm(next); setIsOpen(true); };
    const show = (id: string) => { setFundId(id); setPicked(null); setForm(null); };
    const go = (by: number) => { setMonth(shiftMonth(month, by)); setForm(null); };
    const saved = (date: string, type: string) => {
        setMonth(date.slice(0, 7));
        setPicked(type === "monthly" ? date.slice(0, 7) : date);
        setForm(null);
    };

    const closeButton = (close: () => void) => (
        <button type="button" aria-label="Close / 关闭" onClick={close} className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100">
            <X aria-hidden className="h-5 w-5" />
        </button>
    );
    const sheet = (title: string, close: () => void, body: React.ReactNode) => (
        <Dialog label={title} onClose={close} className="p-0! sm:p-4!">
            <div className="h-full w-full overflow-y-auto bg-white p-4 sm:h-auto sm:max-h-full sm:max-w-xl sm:rounded-2xl">
                <div className="mb-2 flex items-start justify-between gap-3"><h2 className="min-w-0 break-words text-sm font-semibold text-gray-900">{title}</h2>{closeButton(close)}</div>
                {body}
            </div>
        </Dialog>
    );
    const panel = fund && (form || !shown.length ? (
        <ResultForm
            key={`${fund.id}:${open}:${form?.id ?? "new"}`}
            fundId={fund.id} currency={currency} lang={lang}
            result={form && form !== "new" ? form : undefined}
            date={isMonth ? lastDay : open} type={isMonth ? "monthly" : "daily"}
            onSaved={saved} onCancel={shown.length ? () => setForm(null) : undefined}
        />
    ) : (
        <div className="space-y-2">{shown.map((r) => <ResultCard key={r.id} result={r} currency={currency} lang={lang} onEdit={() => setForm(r)} />)}</div>
    ));

    return (
        <div className="space-y-3 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button type="button" aria-label="Back / 返回" onClick={() => router.push(`/admin?lang=${lang}`)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9">
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{t.title}</h1>
                <InfoTip text={t.tip} />
                <button type="button" onClick={() => setDialog("new")} className="nav-press ml-auto inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg bg-gv-gold px-3 text-xs font-semibold text-white hover:bg-gv-gold/90 lg:min-h-9">
                    <Plus aria-hidden className="h-4 w-4" />{t.newFund}
                </button>
            </div>

            <div className="flex gap-2 lg:max-w-md">
                <div className="relative min-w-0 flex-1">
                    <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600" />
                    <input type="search" aria-label={t.search} placeholder={t.search} value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-9" />
                </div>
                {/* The native list lies unseen over the icon, so keyboard and phone pickers work. */}
                <div title={t.filter} className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold lg:h-[38px] lg:w-[38px] ${status === "all" ? "border-gray-400 bg-white text-gray-700" : "border-gv-gold bg-gv-gold/10 text-gv-gold"}`}>
                    <ListFilter aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                    <select aria-label={t.filter} value={status} onChange={(e) => setStatus(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
                        <option value="all">{t.all}</option>
                        <option value="active">{t.active}</option>
                        <option value="inactive">{t.inactive}</option>
                    </select>
                </div>
            </div>

            {!fund ? (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-gray-200 bg-white py-10 text-xs text-gray-600">
                    <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100"><CalendarDays className="h-6 w-6" strokeWidth={1.5} /></span>
                    {t.none}
                </div>
            ) : (
                <>
                    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                        {funds.map((f) => {
                            const latest = resultsOf(f.id).find((r) => r.snapshot_type === "daily") ?? resultsOf(f.id)[0];
                            const active = f.id === fund.id;
                            return (
                                <li key={f.id} className="min-w-0">
                                    <button type="button" aria-pressed={active} onClick={() => show(f.id)} className={`h-full w-full rounded-lg border px-3 py-2 text-left text-xs text-gray-600 ${active ? "border-gv-gold bg-gv-gold/10" : "border-gray-200 bg-white hover:bg-gray-50"}`}>
                                        <span className="block break-words font-semibold text-gray-900">{f.account_name}</span>
                                        <span className="block tabular-nums">{money(Number(f.current_capital), f.base_currency)}</span>
                                        {f.is_active ? latest && <span className={`block font-semibold tabular-nums ${gainText(Number(latest.gain_loss_amount))}`}>{percent(Number(latest.gain_loss_percent))}</span> : <span className="block">{t.inactive}</span>}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>

                    <div className="grid items-start gap-3 lg:grid-cols-[3fr_2fr]">
                        <section aria-label={t.details} className="min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                            <div className="mb-3 flex items-center gap-2">
                                <IconButton icon={ChevronLeft} label={t.prev} onClick={() => go(-1)} />
                                <h2 aria-live="polite" className="text-sm font-semibold text-gray-900">{new Date(`${month}-01T00:00`).toLocaleDateString(zh ? "zh-CN" : "en-GB", { month: "long", year: "numeric" })}</h2>
                                <IconButton icon={ChevronRight} label={t.next} disabled={month >= today.slice(0, 7)} onClick={() => go(1)} />
                                <span className="ml-auto"><IconButton icon={Plus} label={t.add} onClick={() => pick(lastDay, "new")} /></span>
                            </div>
                            <div className="mb-3 grid grid-cols-2 gap-2 text-xs text-gray-600">
                                <p className="rounded-lg bg-gray-50 px-3 py-2">{t.daily}<span className={`block font-semibold tabular-nums ${daily.length ? gainText(total(daily)) : "text-gray-600"}`}>{daily.length ? signed(total(daily), currency) : t.noResult}</span></p>
                                <button type="button" aria-pressed={isMonth} onClick={() => pick(month)} className={`rounded-lg border px-3 py-2 text-left ${isMonth ? "border-gv-gold bg-gv-gold/10" : "border-gray-200 hover:bg-gray-50"}`}>
                                    {t.monthly}
                                    {monthly.length
                                        ? <span className={`block font-semibold tabular-nums ${gainText(total(monthly))}`}>{signed(total(monthly), currency)}</span>
                                        : <span className="flex items-center gap-1 font-semibold text-gv-gold"><Plus aria-hidden className="h-3.5 w-3.5 shrink-0" />{t.addMonthly}</span>}
                                </button>
                            </div>
                            <div className={`grid gap-1 text-xs ${weekends ? "grid-cols-7" : "grid-cols-5"}`}>
                                {t.days.slice(0, weekends ? 7 : 5).map((d) => <span key={d} aria-hidden className="pb-1 text-center text-gray-600">{d}</span>)}
                                {monthCells(month, weekends).map((d, i) => {
                                    if (!d) return <span key={i} />;
                                    const rows = daily.filter((r) => r.snapshot_date === d), gain = total(rows), day = Number(d.slice(8));
                                    if (d > today) return <span key={d} className="min-h-12 p-1.5 text-gray-500">{day}</span>;
                                    return (
                                        <button
                                            key={d} type="button" aria-pressed={d === open} onClick={() => pick(d)}
                                            aria-label={`${formatDate(`${d}T00:00`)}, ${rows.length ? signed(gain, currency) : t.add}`}
                                            className={`min-h-12 min-w-0 rounded-md p-1.5 text-left text-gray-600 ${!rows.length ? "border border-dashed border-gray-300 hover:bg-gray-50" : gain < 0 ? "bg-red-100 hover:bg-red-200" : "bg-emerald-100 hover:bg-emerald-200"} ${d === open ? "ring-2 ring-gv-gold" : ""}`}
                                        >
                                            <span className="block">{day}</span>
                                            {rows.length ? <span className={`block font-semibold tabular-nums ${gainText(gain)}`}>{compact(gain)}</span> : <Plus aria-hidden className="h-3.5 w-3.5" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        <section aria-label={fund.account_name} className="order-first min-w-0 space-y-3 rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600 sm:p-4 lg:order-none">
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <h2 className="break-words text-sm font-semibold text-gray-900">{fund.account_name}</h2>
                                    <p className="break-words">{[fund.account_code, fund.platform_name, fund.is_active ? t.active : t.inactive].filter(Boolean).join(", ")}</p>
                                    {fund.description && <p className="break-words">{fund.description}</p>}
                                </div>
                                <IconButton icon={Pencil} label={t.editFund} onClick={() => setDialog("edit")} />
                            </div>
                            <dl className="space-y-1 [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dd]:text-right [&_dd]:tabular-nums [&_dd]:text-gray-900">
                                <div><dt>{t.current}</dt><dd className="text-sm font-semibold">{money(Number(fund.current_capital), currency)}</dd></div>
                                <div><dt>{t.start}</dt><dd>{money(Number(fund.initial_capital), currency)}</dd></div>
                                {fund.fund_start_date && <div><dt>{t.since}</dt><dd>{formatDate(`${fund.fund_start_date}T00:00`)}</dd></div>}
                            </dl>
                            {isWide && panel}
                            <button type="button" onClick={() => setDialog("clients")} className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-gray-200 px-3 text-left font-semibold text-gray-900 hover:bg-gray-50 lg:min-h-9">
                                <Users aria-hidden className="h-4 w-4 text-gray-600" strokeWidth={1.75} />{t.count(members.length)}<ChevronRight aria-hidden className="ml-auto h-4 w-4 text-gray-600" />
                            </button>
                        </section>
                    </div>

                    {!isWide && isOpen && sheet(fund.account_name, () => { setIsOpen(false); setForm(null); }, panel)}
                    {dialog === "edit" && sheet(t.editFund, () => setDialog(null), <FundForm fund={fund} lang={lang} onDone={() => setDialog(null)} />)}
                    {dialog === "clients" && sheet(`${t.clients}: ${fund.account_name}`, () => setDialog(null), <FundClients fundId={fund.id} members={members} lang={lang} />)}
                </>
            )}
            {dialog === "new" && sheet(t.newFund, () => setDialog(null), <FundForm lang={lang} onDone={() => setDialog(null)} />)}
        </div>
    );
}
