"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import InfoTip from "@/components/InfoTip";
import { monthlyFlows, type LedgerTx } from "@/lib/ledger";

const IN = "#7F640A";
const OUT = "#3B7FC4";
const money = (n: number) => `$ ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const Key = ({ color }: { color: string }) => <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />;

/** Deposits and withdrawals of all clients per month, last 6 months. */
export default function FlowsChart({ deposits, withdrawals, forexRate, lang }: {
    deposits: LedgerTx[]; withdrawals: LedgerTx[]; forexRate: number; lang: "en" | "zh";
}) {
    const zh = lang === "zh";
    const locale = zh ? "zh-CN" : "en-GB";
    const t = zh
        ? { title: "每月存款与提款（美元）", tip: "过去 6 个月已批准的存款与已付款的提款。提款以客户实收金额计算。", in: "存款", out: "提款", none: "过去 6 个月没有存款或提款。", table: "以表格查看", month: "月份" }
        : { title: "Deposits and withdrawals (USD)", tip: "Approved deposits and paid withdrawals in the last 6 months. Withdrawals show the amount the client received.", in: "Deposits", out: "Withdrawals", none: "No deposits or withdrawals in the last 6 months.", table: "View as table", month: "Month" };
    const data = monthlyFlows(deposits, withdrawals, forexRate).map(({ month, ...flow }) => ({
        label: month.toLocaleDateString(locale, { month: "short" }),
        full: month.toLocaleDateString(locale, { month: "long", year: "numeric" }),
        ...flow,
    }));

    return (
        <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-semibold text-gray-900">{t.title}</h2>
                    <InfoTip text={t.tip} />
                </div>
                <div className="flex gap-4 text-xs text-gray-700">
                    <span className="flex items-center gap-1.5"><Key color={IN} />{t.in}</span>
                    <span className="flex items-center gap-1.5"><Key color={OUT} />{t.out}</span>
                </div>
            </div>
            {data.every((d) => !d.deposits && !d.withdrawals) ? (
                <p className="py-8 text-center text-xs text-gray-600">{t.none}</p>
            ) : (
                <>
                    <div className="mt-3 h-52" aria-hidden>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data} barGap={2} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                                <CartesianGrid vertical={false} stroke="#E8E6E1" />
                                <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#E8E6E1" }} tick={{ fontSize: 12, fill: "#4B5563" }} />
                                <YAxis
                                    width={48}
                                    tickLine={false}
                                    axisLine={false}
                                    tick={{ fontSize: 12, fill: "#4B5563" }}
                                    tickFormatter={(v: number) => (Math.abs(v) >= 10000 ? `${v / 1000}K` : v.toLocaleString("en-US"))}
                                />
                                <Tooltip
                                    cursor={{ fill: "#F5F5F3" }}
                                    content={({ active, payload }) => active && payload?.[0] ? (
                                        <div className="space-y-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900">
                                            <p className="text-gray-600">{payload[0].payload.full}</p>
                                            <p className="flex items-center gap-1.5"><Key color={IN} />{t.in}<span className="ml-auto pl-3 font-semibold tabular-nums">{money(payload[0].payload.deposits)}</span></p>
                                            <p className="flex items-center gap-1.5"><Key color={OUT} />{t.out}<span className="ml-auto pl-3 font-semibold tabular-nums">{money(payload[0].payload.withdrawals)}</span></p>
                                        </div>
                                    ) : null}
                                />
                                <Bar dataKey="deposits" fill={IN} maxBarSize={24} radius={[4, 4, 0, 0]} />
                                <Bar dataKey="withdrawals" fill={OUT} maxBarSize={24} radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                    <details className="mt-3 text-xs text-gray-700">
                        <summary className="cursor-pointer font-medium">{t.table}</summary>
                        <table className="mt-2 w-full">
                            <thead>
                                <tr className="text-left text-gray-600">
                                    <th scope="col" className="py-1 font-medium">{t.month}</th>
                                    <th scope="col" className="py-1 text-right font-medium">{t.in}</th>
                                    <th scope="col" className="py-1 text-right font-medium">{t.out}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.map((d) => (
                                    <tr key={d.full} className="border-t border-gray-100">
                                        <td className="py-1">{d.full}</td>
                                        <td className="py-1 text-right tabular-nums">{money(d.deposits)}</td>
                                        <td className="py-1 text-right tabular-nums">{money(d.withdrawals)}</td>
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
