const LABELS: Record<string, [en: string, zh: string]> = {
    "Deposit Approved": ["Deposit approved", "存款已批准"],
    "Deposit Rejected": ["Deposit rejected", "存款已拒绝"],
    "Withdrawal Rejected": ["Withdrawal rejected", "提款已拒绝"],
    "Withdrawal Accepted": ["Withdrawal approved", "提款已批准"],
    "Withdrawal Released": ["Withdrawal paid", "提款已付款"],
    "Dividend Received": ["Dividend credited", "股息已入账"],
    "Bonus Awarded": ["Bonus credited", "奖金已入账"],
    "Withdrawal Penalty": ["Early withdrawal penalty", "提前提款罚金"],
    "Adjustment": ["Balance adjusted", "结余调整"],
    "User Archived": ["Client archived", "客户已归档"],
    "User Deactivated": ["Client suspended", "客户已暂停"],
    "User Reactivated": ["Client reactivated", "客户已重新启用"],
    "KYC Verified": ["KYC approved", "KYC 已批准"],
    "KYC Rejected": ["KYC rejected", "KYC 已拒绝"],
    "Identification Verification": ["Identity verification", "身份验证"],
    "Adjustment (Capital)": ["Balance adjusted (Principal)", "结余调整（本金）"],
    "Adjustment (Deposit)": ["Balance adjusted (Principal)", "结余调整（本金）"],
    "Adjustment (Dividend)": ["Balance adjusted (Dividends)", "结余调整（股息）"],
    Verified: ["KYC approved", "KYC 已批准"],
    Rejected: ["KYC rejected", "KYC 已拒绝"],
};

/** Stored action names stay as they are; this is only what staff read. */
export const auditLabel = (action: string | null | undefined, lang: "en" | "zh") =>
    (action && LABELS[action]?.[lang === "zh" ? 1 : 0]) || action?.replace(/^Adjustment \(/, lang === "zh" ? "结余调整 (" : "Balance adjusted (") || "-";
