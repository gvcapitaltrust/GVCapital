import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDate, formatDateTime } from "@/lib/dateUtils";
import { statementFor, withdrawalBreakdown, type LedgerTx } from "@/lib/ledger";
import { signedUSD } from "@/lib/txDisplay";

/** One month's statement as a PDF. `month` is the first day of that month. */
export function statementPdf(holder: string, balanceUSD: number, transactions: (LedgerTx & { ref_id?: string | null })[], forexRate: number, month: Date) {
    const doc = new jsPDF();
    const lastTable = () => (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable;
    // The PDF font has no Chinese characters, so the document stays in English.
    const periodEnd = new Date(new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime() - 1);
    const monthName = month.toLocaleString("en", { month: "long", year: "numeric" });
    
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 45, 'F');
    
    doc.setTextColor(212, 175, 55);
    doc.setFontSize(24);
    doc.setFont("helvetica", "bold");
    doc.text("GV CAPITAL TRUST", 20, 28);
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("ACCOUNT STATEMENT", 130, 28);

    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("ACCOUNT DETAILS", 20, 55);
    
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text(`Account Holder: ${holder}`, 20, 62);
    doc.setFont("helvetica", "normal");
    doc.text(`Statement Period: ${monthName}${periodEnd > new Date() ? " (to date)" : ""}`, 20, 68);
    doc.text(`Date Generated: ${formatDateTime(new Date())}`, 20, 74);
    doc.text(`Currency: USD (US Dollar)`, 20, 80);

    const statement = statementFor(transactions, balanceUSD, forexRate, month, periodEnd);

    const formatUSD = (usd: number) => `${usd < 0 ? "-" : ""}$ ${Math.abs(usd).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const summaryBody = [
        ['Opening Balance', formatUSD(statement.openingUSD)],
        ['Deposits', formatUSD(statement.depositsUSD)],
        ['Dividends and Bonuses', formatUSD(statement.earningsUSD)],
        ['Withdrawals (Net)', formatUSD(-statement.withdrawalsUSD)],
    ];
    if (statement.penaltiesUSD > 0) summaryBody.push(['Early Withdrawal Penalties', formatUSD(-statement.penaltiesUSD)]);
    if (statement.otherUSD !== 0) summaryBody.push(['Other Adjustments', formatUSD(statement.otherUSD)]);
    summaryBody.push(['Closing Balance', formatUSD(statement.closingUSD)]);

    autoTable(doc, {
        startY: 90,
        head: [['Account Summary', "Amount (USD)"]],
        body: summaryBody,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [212, 175, 55], fontStyle: 'bold' },
        bodyStyles: { fontSize: 9, cellPadding: 5 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } }
    });

    const txBody = statement.rows.map(tx => {
        const usd = tx.type === 'Withdrawal' ? -withdrawalBreakdown(tx, forexRate).grossUSD : signedUSD(tx, forexRate);
        return [
            formatDate(tx.created_at || tx.transfer_date || ""),
            tx.ref_id || "-",
            tx.metadata?.description || tx.type || "-",
            { content: formatUSD(usd), styles: { fontSize: 8, halign: 'right' as const } }
        ];
    });

    autoTable(doc, {
        startY: lastTable().finalY + 15,
        head: [['Date', "Reference number", "Description", 'Amount (USD)']],
        body: txBody,
        theme: 'striped',
        headStyles: { fillColor: [71, 85, 105], fontSize: 8 },
        bodyStyles: { fontSize: 8, cellPadding: 4 },
        columnStyles: { 2: { cellWidth: 80 }, 3: { halign: 'right', fontStyle: 'bold' } }
    });

    const finalY = lastTable().finalY + 20;
    doc.setDrawColor(226, 232, 240);
    doc.line(20, finalY, 190, finalY);
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(7);
    doc.text("PRIVATE AND CONFIDENTIAL", 20, finalY + 10);
    doc.text("This is a computer-generated statement. No signature is required. Please tell us of any error at support@gvcapital.asia.", 20, finalY + 15);

    return doc.output("bloburl").toString();
}
