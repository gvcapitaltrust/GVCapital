import { bookPeriods } from "@/lib/books";
import { useAccounting } from "@/providers/AccountingProvider";

export default function PeriodSelect() {
    const { period, setPeriod } = useAccounting();
    return (
        <select aria-label="Period" value={period.label} onChange={(e) => setPeriod(bookPeriods().find((p) => p.label === e.target.value)!)} className="w-auto!">
            {bookPeriods().map((p) => <option key={p.label}>{p.label}</option>)}
        </select>
    );
}
