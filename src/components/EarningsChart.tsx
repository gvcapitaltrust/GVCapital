"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { monthlyEarnings, type LedgerTx } from "@/lib/ledger";

const money = (n: number) => `$ ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Dividends and bonuses received per month, last 12 months. */
export default function EarningsChart({ transactions, forexRate, lang }: { transactions: LedgerTx[]; forexRate: number; lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const locale = zh ? "zh-CN" : "en-GB";
    const data = monthlyEarnings(transactions, forexRate).map(({ month, usd }) => ({
        label: month.toLocaleDateString(locale, { month: "short" }),
        full: month.toLocaleDateString(locale, { month: "long", year: "numeric" }),
        usd,
    }));
    const total = data.reduce((sum, d) => sum + d.usd, 0);

    return (
        <section className="rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
            <h3 className="text-sm font-semibold text-gray-900">{zh ? "每月股息与奖金（美元）" : "Monthly dividends and bonuses (USD)"}</h3>
            <p className="mt-1 text-xs text-gray-600">
                {zh ? "过去 12 个月的股息与奖金：" : "Dividends and bonuses, last 12 months: "}{money(total)}
            </p>
            {data.every((d) => d.usd === 0) ? (
                <p className="py-8 text-center text-sm text-gray-600">{zh ? "暂无股息记录。" : "No dividends yet."}</p>
            ) : (
                <>
                    <div className="mt-3 h-56" aria-hidden>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                                <CartesianGrid vertical={false} stroke="#E8E6E1" />
                                <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#E8E6E1" }} tick={{ fontSize: 12, fill: "#4B5563" }} />
                                <YAxis
                                    width={56}
                                    tickLine={false}
                                    axisLine={false}
                                    tick={{ fontSize: 12, fill: "#4B5563" }}
                                    tickFormatter={(v: number) => (Math.abs(v) >= 10000 ? `${v / 1000}K` : v.toLocaleString("en-US"))}
                                />
                                <Tooltip
                                    cursor={{ fill: "#F5F5F3" }}
                                    content={({ active, payload }) => active && payload?.[0] ? (
                                        <div className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900">
                                            <p className="text-gray-600">{payload[0].payload.full}</p>
                                            <p className="font-semibold tabular-nums">{money(payload[0].payload.usd)}</p>
                                        </div>
                                    ) : null}
                                />
                                <Bar dataKey="usd" fill="var(--color-gv-gold)" maxBarSize={24} radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                    <details className="mt-4 text-xs text-gray-700">
                        <summary className="cursor-pointer font-medium">{zh ? "以表格查看" : "View as table"}</summary>
                        <table className="mt-2 w-full">
                            <thead>
                                <tr className="text-left text-gray-600">
                                    <th scope="col" className="py-1 font-medium">{zh ? "月份" : "Month"}</th>
                                    <th scope="col" className="py-1 text-right font-medium">{zh ? "金额" : "Amount"}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.map((d) => (
                                    <tr key={d.full} className="border-t border-gray-100">
                                        <td className="py-1">{d.full}</td>
                                        <td className="py-1 text-right tabular-nums">{money(d.usd)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </details>
                </>
            )}
        </section>
    );
}
