"use client";

import React, { useState } from "react";

/** Shows a long list one page at a time. */
export function usePaged<T>(rows: T[], lang: "en" | "zh" = "en", size = 25) {
    const [page, setPage] = useState(0);
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const current = Math.min(page, pages - 1); // a filter can shorten the list
    const button = "rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-900 disabled:opacity-40";

    return {
        pageRows: rows.slice(current * size, (current + 1) * size),
        pager: pages > 1 && (
            <nav aria-label={lang === "zh" ? "分页" : "Pages"} className="flex items-center justify-between gap-3 p-3 sm:p-4 text-xs text-gray-600">
                <button type="button" className={button} disabled={current === 0} onClick={() => setPage(current - 1)}>
                    {lang === "zh" ? "上一页" : "Previous"}
                </button>
                <span className="tabular-nums">
                    {current * size + 1}–{Math.min(rows.length, (current + 1) * size)} / {rows.length}
                </span>
                <button type="button" className={button} disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
                    {lang === "zh" ? "下一页" : "Next"}
                </button>
            </nav>
        ),
    };
}
