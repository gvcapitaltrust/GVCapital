/** A CSV file for Excel. Text that Excel would run as a formula gets a leading apostrophe; numbers are written with two decimals. */
export function csvOf(rows: (string | number)[][]) {
    const cell = (value: string | number) => {
        if (typeof value === "number") return value.toFixed(2);
        return `"${(/^\s*[=+\-@]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
    };
    // The leading mark tells Excel the file is UTF-8, so Chinese names open correctly.
    return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
