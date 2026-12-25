"use client";

import React from "react";
import { X } from "lucide-react";
import Dialog from "@/components/Dialog";
import { TIERS, formatUSD, type Tier } from "@/lib/tierUtils";

interface ComparisonTableProps {
  onClose: () => void;
  lang: "en" | "zh";
  currentId: string;
}

export default function ComparisonTable({ onClose, lang, currentId }: ComparisonTableProps) {
  const zh = lang === "zh";
  const title = zh ? "比较配套" : "Compare Plans";
  const percent = (rate: number) => `${(rate * 100).toFixed(0)}%`;
  const rows: [label: string, value: (tier: Tier) => string][] = [
    [zh ? "本金" : "Principal", (t) => t.id === "vvip" ? `≥ ${formatUSD(t.minAmount)}` : `${formatUSD(t.minAmount)} – ${formatUSD(t.maxAmount)}`],
    [zh ? "每月股息" : "Monthly dividend", (t) => `${zh ? "最高" : "up to"} ${percent(t.maxDividend)}`],
    [zh ? "全年奖金" : "Yearly bonus", (t) => t.yearlyBonus ? `+${percent(t.yearlyBonus)}${t.id === "platinum" ? "*" : ""}` : "–"],
    [zh ? "锁定期" : "Lock-in period", (t) => {
      const months = t.id === "platinum" ? zh ? "6 或 12" : "6 or 12" : t.lockInMonths;
      return `${months} ${zh ? "个月" : "months"}${t.id === "platinum" ? "*" : ""}`;
    }],
  ];

  return (
    <Dialog label={title} onClose={onClose}>
      <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600 shadow-2xl sm:p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          <button type="button" aria-label="Close / 关闭" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 lg:h-9 lg:w-9"><X aria-hidden className="h-4 w-4" /></button>
        </div>
        <table className="mt-2 w-full table-fixed border-collapse text-center">
          <thead>
            <tr>
              <td />
              {TIERS.map((t) => (
                <th key={t.id} scope="col" className={`px-1 py-2 align-top font-semibold ${t.id === currentId ? "rounded-t-lg bg-gv-gold/10 text-gv-gold" : "text-gray-900"}`}>
                  {t.name}{t.id === currentId && <span className="block font-normal">{zh ? "您的配套" : "Your plan"}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label} className="border-t border-gray-200">
                <th scope="row" className="py-3 pr-1 text-left font-normal">{label}</th>
                {TIERS.map((t) => <td key={t.id} className={`whitespace-normal! px-1 py-3 font-semibold tabular-nums text-gray-900 ${t.id === currentId ? "bg-gv-gold/10" : ""}`}>{value(t)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3">
          {zh ? "股息按您的本金每月计算。股息率仅为目标，并非保证。" : "Dividends are calculated monthly on your principal. Rates are targets and are not guaranteed."}
          <br />
          {zh ? "* Platinum 客户存款时可选择 6 或 12 个月锁定期，选择 12 个月才可获全年奖金。" : "* Platinum clients choose a 6 or 12-month lock-in when they deposit. Only 12 months earns the yearly bonus."}
        </p>
      </div>
    </Dialog>
  );
}
