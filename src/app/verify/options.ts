// What is saved (left) never changes with the language; staff read these values.
type Option = [value: string, en: string, zh: string];
const same = (value: string, zh: string): Option => [value, value, zh];

export const GENDERS: Option[] = [same("Male", "男"), same("Female", "女"), same("Other", "其他")];
export const PURPOSES: Option[] = [same("Investment", "投资"), same("Hedging", "对冲"), same("Speculation", "投机")];
export const EMPLOYMENTS: Option[] = [same("Full-time", "全职"), same("Part-time", "兼职"), same("Freelancer", "自由职业者"), ["Business Owner", "Business owner", "企业主"], same("Retired", "已退休"), same("Unemployed", "失业"), same("Student", "学生")];
export const INDUSTRIES: Option[] = [same("Finance", "金融"), ["Tech", "Technology", "科技"], same("Healthcare", "医疗保健"), same("Manufacturing", "制造"), same("Education", "教育"), ["Real Estate", "Real estate", "房地产"], same("Law", "法律"), same("Media", "媒体"), same("Travel", "旅游"), same("Energy", "能源"), same("Retail", "零售"), same("Other", "其他")];
export const SOURCES: Option[] = [same("Salary", "薪资"), ["Business Profits", "Business profits", "生意盈利"], same("Savings", "储蓄"), same("Inheritance", "遗产"), same("Investments", "投资收益")];
export const AMOUNTS: Option[] = [["<$10k", "Below $ 10,000", "低于 $ 10,000"], ["$10k-$50k", "$ 10,000 to $ 50,000", "$ 10,000 至 $ 50,000"], ["$50k-$100k", "$ 50,000 to $ 100,000", "$ 50,000 至 $ 100,000"], ["$100k-$500k", "$ 100,000 to $ 500,000", "$ 100,000 至 $ 500,000"], ["$500k+", "Above $ 500,000", "高于 $ 500,000"]];
export const ID_TYPES: Option[] = [["ID Card", "MyKad or ID card", "身份证"], same("Passport", "护照"), ["Driver's License", "Driving licence", "驾驶执照"], ["Residence Permit", "Residence permit", "居留证"], ["Military ID", "Military ID", "军人证"]];

/** What the page shows for a saved value. A value from an older form is shown as it is. */
export const labelOf = (options: Option[], value: string | null | undefined, lang: "en" | "zh") =>
    options.find(([saved]) => saved === value)?.[lang === "zh" ? 2 : 1] ?? value ?? "";

const COUNTRY_CODES = "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");

export const countryName = (saved: string | null | undefined, lang: "en" | "zh") =>
    saved ? countries(lang, saved).find(([value]) => value === saved)![1] : "";

/** Malaysia first, then by name. A saved country that is not on the list stays on it. */
export function countries(lang: "en" | "zh", saved: string): [value: string, label: string][] {
    const en = new Intl.DisplayNames("en", { type: "region" });
    const local = new Intl.DisplayNames(lang, { type: "region" });
    const list = COUNTRY_CODES.map((code): [string, string] => [en.of(code)!, local.of(code)!])
        .sort(([a, la], [b, lb]) => Number(b === "Malaysia") - Number(a === "Malaysia") || la.localeCompare(lb, lang));
    return !saved || list.some(([value]) => value === saved) ? list : [[saved, saved], ...list];
}
