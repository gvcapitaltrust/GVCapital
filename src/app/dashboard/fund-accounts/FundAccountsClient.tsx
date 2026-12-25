"use client";

import React, { useState } from "react";
import { ChartColumn, ChevronDown } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import { formatDate } from "@/lib/dateUtils";
import { localToday, money, percent, signed } from "@/lib/fundCalendar";
import { fundReport, type Period } from "@/lib/fundResults";
import { useUser } from "@/providers/UserProvider";
import { usd } from "../usd";
import FundChart from "./FundChart";

type Lang = "en" | "zh";
const card = "min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4";
const tone = (n: number) => (n < 0 ? "text-red-700" : "text-emerald-700");
const day = (date: string) => formatDate(`${date}T00:00`);

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
    return (
        <div role="group" aria-label={label} className="flex gap-1 rounded-xl bg-gray-200/60 p-1">
            {options.map(([id, text]) => (
                <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`min-h-11 flex-1 whitespace-nowrap rounded-lg px-3 text-xs lg:min-h-8 ${value === id ? "bg-white font-semibold text-gv-gold ring-1 ring-gray-200" : "text-gray-700 hover:text-gray-900"}`}>{text}</button>
            ))}
        </div>
    );
}

export default function FundAccountsClient({ lang }: { lang: Lang }) {
    const zh = lang === "zh";
    const { fundAccounts, loading } = useUser();
    const [selectedId, setSelectedId] = useState<string | null>(null);

    if (loading) return <PageSkeleton />;
    const fund = fundAccounts.find((f) => f.id === selectedId) ?? fundAccounts[0];

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "基金表现" : "Fund Performance"}</h1>
                <InfoTip text={zh ? "您所投资基金的表现。过往表现并不保证未来结果。" : "Results of the funds your money is invested in. Past performance does not guarantee future results."} />
            </div>
            {!fund ? (
                <section className={`${card} flex flex-col items-center gap-2 py-8 text-center`}>
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gv-gold/10 text-gv-gold"><ChartColumn aria-hidden className="h-6 w-6" strokeWidth={1.75} /></span>
                    <h2 className="text-sm font-semibold text-gray-900">{zh ? "尚未投资基金" : "No fund yet"}</h2>
                    <p className="max-w-sm">{zh ? "您的资金尚未投入基金。如有疑问，请联系我们。" : "Your money has not been placed in a fund yet. Please contact us if you have questions."}</p>
                </section>
            ) : (
                <>
                    {fundAccounts.length > 1 && (
                        <div role="group" aria-label={zh ? "您的基金" : "Your funds"} className="flex flex-wrap gap-2">
                            {fundAccounts.map((f) => (
                                <button key={f.id} type="button" aria-pressed={f.id === fund.id} onClick={() => setSelectedId(f.id)} className={`nav-press min-h-11 rounded-full border px-3 text-xs font-semibold lg:min-h-9 ${f.id === fund.id ? "border-gv-gold bg-gv-gold/10 text-gv-gold" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`}>{f.account_name}</button>
                            ))}
                        </div>
                    )}
                    <Fund key={fund.id} fund={fund} lang={lang} />
                </>
            )}
        </div>
    );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Fund({ fund, lang }: { fund: any; lang: Lang }) {
    const zh = lang === "zh";
    const [view, setView] = useState<"month" | "day">("month");
    const [mode, setMode] = useState<"size" | "return">("size");

    const allocated = Number(fund.allocated_amount_usd || 0);
    const size = Number(fund.current_capital || 0);
    const currency = fund.base_currency || "USD";
    const report = fundReport(fund.performance, allocated, fund.joined_at);
    const periods = view === "month" ? report.months : report.days;
    const { pageRows, pager } = usePaged([...periods].reverse(), lang, 12);

    const label = (key: string, short = false) => {
        const [y, m, d] = key.split("-").map(Number);
        return new Date(y, m - 1, d || 1).toLocaleDateString(zh ? "zh-CN" : "en-GB", { ...(d && { day: "numeric" }), month: "short", ...(!short && { year: "numeric" }) });
    };
    const joinedMonth = fund.joined_at ? localToday(new Date(fund.joined_at)).slice(0, 7) : "";
    const yours = (p: Period) => p.yours !== null ? `${zh ? "您：" : "You: "}${signed(p.yours)}`
        : p.key === joinedMonth ? (zh ? "您于本月投资，不计入" : "You joined this month, not counted")
        : (zh ? "您投资之前" : "Before you joined");
    const none = <span className="font-normal text-gray-600">{zh ? "暂无数据" : "No data yet"}</span>;
    const gain = report.yourGain;

    const figures: [label: string, value: React.ReactNode, note: React.ReactNode][] = [
        [`${zh ? "最新一日" : "Latest day"}${report.latestDay ? `, ${label(report.latestDay.key, true)}` : ""}`, report.latestDay ? <span className={tone(report.latestDay.percent)}>{percent(report.latestDay.percent)}</span> : none, report.latestDay && yours(report.latestDay)],
        [`${zh ? "最新月份" : "Latest month"}${report.latestMonth ? `, ${label(report.latestMonth.key, true)}` : ""}`, report.latestMonth ? <span className={tone(report.latestMonth.percent)}>{percent(report.latestMonth.percent)}</span> : none, report.latestMonth && yours(report.latestMonth)],
        [zh ? "盈利月份" : "Profitable months", report.closedMonths ? `${report.profitableMonths} / ${report.closedMonths}` : none, report.best !== null && report.worst !== null && (zh ? `最佳 ${percent(report.best)}，最差 ${percent(report.worst)}` : `Best ${percent(report.best)}, worst ${percent(report.worst)}`)],
        [zh ? "最大跌幅" : "Largest fall", report.months.length ? `${report.largestFall.toFixed(2)}%` : none, zh ? "由最高至最低" : "From highest to lowest"],
    ];
    const more: [label: string, value: string, tip?: string][] = [
        [zh ? "基金总额" : "Fund size", money(size, currency)],
        [zh ? "基金起始总额" : "Starting fund size", money(Number(fund.initial_capital || 0), currency)],
        [zh ? "基金成立日期" : "Fund start date", fund.fund_start_date ? day(fund.fund_start_date) : "-"],
        [zh ? "您的投资日期" : "You joined on", fund.joined_at ? formatDate(fund.joined_at) : "-"],
        [zh ? "基金总回报" : "Fund total return", report.totalReturn === null ? "-" : percent(report.totalReturn), zh ? "由每期收益率计算，不受存入或提出基金的资金影响。包括您投资之前的表现。" : "Worked out from each period's return, so money added to or taken from the fund does not change it. It includes results from before you joined."],
        [zh ? "年化收益率" : "Annualised return", report.annualised === null ? (zh ? "满 12 个月后显示" : "Shown after 12 months") : percent(report.annualised)],
        [zh ? "记录期数" : "Results recorded", zh ? `${report.months.length} 个月，${report.days.length} 日` : `${report.months.length} months, ${report.days.length} days`],
    ];

    return (
        <>
            <section aria-label={zh ? "您的投资" : "Your investment"} className="rounded-2xl bg-slate-900 p-4 text-gray-300">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                    <div className="min-w-0"><dt>{zh ? "您的金额" : "Your amount"}</dt><dd className="mt-0.5 text-sm font-semibold tabular-nums text-white">{usd(allocated)}</dd></div>
                    {/* The amount is in USD, so a share only makes sense in a USD fund. */}
                    {currency === "USD" && size > 0 && <div className="min-w-0 sm:order-last"><dt>{zh ? "您在基金中的份额" : "Your share of the fund"}</dt><dd className="mt-0.5 text-sm font-semibold tabular-nums text-white">{((allocated / size) * 100).toFixed(2)}%</dd></div>}
                    <div className="col-span-2 min-w-0 sm:col-span-1">
                        <dt className="flex items-center gap-1.5">{zh ? "投资以来的预计盈亏" : "Estimated gain or loss since you joined"}<InfoTip className="[&>button]:text-gray-300" text={zh ? "按您目前的金额及基金收益率估算，并非可提款的股息。实际股息请查看主页。" : "Estimated from your current amount and the fund's returns. It is not a dividend you can withdraw. See Home for the dividends you received."} /></dt>
                        <dd className={`mt-0.5 text-sm font-semibold tabular-nums ${gain === null ? "text-white" : gain < 0 ? "text-red-300" : "text-emerald-300"}`}>{gain === null ? (zh ? "暂无数据" : "No results yet") : signed(gain)}</dd>
                    </div>
                </dl>
            </section>

            <section className={card}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="break-words text-sm font-semibold text-gray-900">{fund.account_name}</h2>
                        <p className="break-words">{[fund.account_code, fund.platform_name, !fund.is_active && (zh ? "已停用" : "Inactive")].filter(Boolean).join(", ")}</p>
                        {report.lastDate && <p>{zh ? "最后更新：" : "Last updated: "}{day(report.lastDate)}</p>}
                    </div>
                    <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                        <Choice label={zh ? "期间" : "Period"} value={view} onChange={setView} options={[["month", zh ? "每月" : "Monthly"], ["day", zh ? "每日" : "Daily"]]} />
                        <Choice label={zh ? "图表" : "Chart"} value={mode} onChange={setMode} options={[["size", zh ? "基金总值" : "Fund size"], ["return", zh ? "收益率" : "Return %"]]} />
                    </div>
                </div>
                <div className="mt-3">
                    {periods.length ? <FundChart periods={periods} mode={mode} currency={currency} label={label} /> : <p className="py-8 text-center">{zh ? "暂无表现记录。" : "No results recorded yet."}</p>}
                </div>
            </section>

            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {figures.map(([name, value, note]) => (
                    <div key={name} className={card}><dt>{name}</dt><dd className="mt-0.5"><span className="text-sm font-semibold tabular-nums text-gray-900">{value}</span>{note && <span className="block">{note}</span>}</dd></div>
                ))}
            </dl>

            {periods.length > 0 && (
                <section className={card}>
                    <h2 className="text-sm font-semibold text-gray-900">{view === "month" ? (zh ? "每月表现" : "Results by month") : (zh ? "每日表现" : "Results by day")}</h2>
                    <div className="mt-1 divide-y divide-gray-100">
                        {pageRows.map((p) => (
                            <details key={p.key} className="group">
                                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
                                    <span className="min-w-0 flex-1 font-semibold text-gray-900">{label(p.key)}{view === "month" && p.fromDaily && <span className="block font-normal text-gray-600">{zh ? "按每日表现计算" : "From daily results"}</span>}</span>
                                    <span className="text-right tabular-nums"><span className={`font-semibold ${tone(p.percent)}`}>{percent(p.percent)}</span><span className="block">{yours(p)}</span></span>
                                    <ChevronDown aria-hidden className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
                                </summary>
                                <dl className="mb-3 space-y-1 rounded-lg bg-gray-50 p-3">
                                    {([[zh ? "期初总值" : "Opening value", money(p.opening, currency)], [zh ? "期末总值" : "Closing value", money(p.closing, currency)], [zh ? "基金盈亏" : "Fund gain or loss", signed(p.gain, currency)]] as const).map(([name, value]) => (
                                        <div key={name} className="flex justify-between gap-3"><dt>{name}</dt><dd className="tabular-nums text-gray-900">{value}</dd></div>
                                    ))}
                                    {p.notes.length > 0 && <div className="flex justify-between gap-3"><dt className="shrink-0">{zh ? "备注" : "Notes"}</dt><dd className="min-w-0 break-words text-right text-gray-900">{p.notes.join(" ")}</dd></div>}
                                </dl>
                            </details>
                        ))}
                    </div>
                    {pager}
                </section>
            )}

            <details className={`${card} group`}>
                <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-gray-900 [&::-webkit-details-marker]:hidden">{zh ? "基金资料" : "Fund details"}<ChevronDown aria-hidden className="h-4 w-4 transition-transform group-open:rotate-180" /></summary>
                {fund.description && <p className="mt-1 break-words">{fund.description}</p>}
                <dl className="mt-1 divide-y divide-gray-100">
                    {more.map(([name, value, tip]) => (
                        <div key={name} className="flex justify-between gap-3 py-2"><dt className="flex items-center gap-1.5">{name}{tip && <InfoTip text={tip} />}</dt><dd className="text-right font-semibold tabular-nums text-gray-900">{value}</dd></div>
                    ))}
                </dl>
            </details>
        </>
    );
}
