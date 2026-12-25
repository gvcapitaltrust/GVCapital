export const OTHER_BANK = "Other";

/** Banks a client can choose from, with the Chinese name beside it where there is one. */
export const BANKS: [name: string, zh?: string][] = [
    ["Maybank", "马来亚银行"], ["CIMB Bank", "联昌银行"], ["Public Bank", "大众银行"], ["RHB Bank", "兴业银行"], ["Hong Leong Bank", "丰隆银行"],
    ["AmBank", "大马银行"], ["UOB Malaysia", "大华银行"], ["OCBC Bank Malaysia", "华侨银行"], ["HSBC Bank Malaysia", "汇丰银行"],
    ["Bank Islam Malaysia", "马来西亚伊斯兰银行"], ["Affin Bank", "艾芬银行"], ["Alliance Bank", "安联银行"], ["Standard Chartered Malaysia", "渣打银行"],
    ["MBSB Bank"], ["Bank Rakyat"], ["Bank Muamalat"], ["Bank Simpanan Nasional (BSN)"],
];

/** The list entry for a saved bank name, and the typed name when it is not on the list. Older records hold names like "Maybank (马来亚银行)". */
export function bankChoice(saved: string): { bank: string; typed: string } {
    if (!saved) return { bank: "", typed: "" };
    const listed = BANKS.find(([name]) => saved === name || saved.startsWith(`${name} (`));
    if (listed) return { bank: listed[0], typed: "" };
    return { bank: OTHER_BANK, typed: saved === OTHER_BANK || saved === "其他 (Other)" ? "" : saved };
}
