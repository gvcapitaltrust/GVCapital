const PAGE = 1000;

/** Supabase returns at most 1,000 rows per request; this reads every page. Order the query by a unique column. */
export async function fetchAll<T>(
    page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
    const rows: T[] = [];
    for (;;) {
        const { data, error } = await page(rows.length, rows.length + PAGE - 1);
        if (error) throw new Error(error.message);
        rows.push(...(data ?? []));
        if (!data || data.length < PAGE) return rows;
    }
}
