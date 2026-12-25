/** Receipts and KYC documents may be photos or PDFs; an <img> cannot show a PDF. */
export default function ReceiptPreview({ url, isPdf, label = "Receipt / 凭证", className = "" }: { url: string; isPdf: boolean; label?: string; className?: string }) {
    return isPdf
        ? <iframe src={url} title={label} className={`w-full h-full min-h-[50vh] bg-white ${className}`} />
        : <img src={url} alt={label} className={`max-w-full max-h-full mx-auto object-contain ${className}`} />;
}

export const isPdf = (name?: string | null) => /\.pdf$/i.test(name ?? "");
