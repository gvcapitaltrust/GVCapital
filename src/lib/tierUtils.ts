export interface Tier {
  id: string;
  name: string;
  minAmount: number;
  maxAmount: number;
  minDividend: number;
  maxDividend: number;
  yearlyBonus?: number;
  lockInMonths: number;
  color: string;
  benefits: string[];
}

export const TIERS: Tier[] = [
  {
    id: "silver",
    name: "Silver",
    minAmount: 1,
    maxAmount: 2999,
    minDividend: 0.03,
    maxDividend: 0.03,
    lockInMonths: 6,
    color: "zinc",
    benefits: [],
  },
  {
    id: "gold",
    name: "Gold",
    minAmount: 3000,
    maxAmount: 4999,
    minDividend: 0.03,
    maxDividend: 0.05,
    lockInMonths: 6,
    color: "slate",
    benefits: [],
  },
  {
    id: "platinum",
    name: "Platinum",
    minAmount: 5000,
    maxAmount: 9999,
    minDividend: 0.05,
    maxDividend: 0.05,
    yearlyBonus: 0.05,
    lockInMonths: 6,
    color: "gv-gold",
    benefits: [],
  },
  {
    id: "vvip",
    name: "VVIP",
    minAmount: 10000,
    maxAmount: Number.MAX_SAFE_INTEGER,
    minDividend: 0.06,
    maxDividend: 0.06,
    yearlyBonus: 0.06,
    lockInMonths: 12,
    color: "amber",
    benefits: [],
  },
];

export const getTierByAmount = (amountUSD: number): Tier => {
  if (amountUSD < 1) {
    return {
      id: "none",
      name: "No Plan",
      minAmount: 0,
      maxAmount: 0,
      minDividend: 0,
      maxDividend: 0,
      lockInMonths: 0,
      color: "zinc",
      benefits: [],
    };
  }
  // Find highest tier where amount is greater than or equal to minAmount (USD)
  const matchingTiers = TIERS.filter((t) => amountUSD >= t.minAmount);
  if (matchingTiers.length === 0) return TIERS[0];
  return matchingTiers[matchingTiers.length - 1];
};

export const LONG_LOCK_MONTHS = 12;

/** Platinum clients may choose the long lock-in; every other plan has one fixed period. */
export const lockMonthsFor = (amountUSD: number, long: boolean): number => {
  const tier = getTierByAmount(amountUSD);
  return tier.id === "platinum" && long ? LONG_LOCK_MONTHS : tier.lockInMonths || 6;
};

/** Platinum earns the yearly bonus only on the long lock-in. */
export const yearlyBonusFor = (plan: Tier, lockMonths: number): number =>
  plan.id === "platinum" && lockMonths < LONG_LOCK_MONTHS ? 0 : plan.yearlyBonus ?? 0;

/** A plan set by staff wins over the one the balance gives. */
export const planFor = (setByStaff: string | null | undefined, amountUSD: number): Tier =>
  TIERS.find((t) => t.name === setByStaff) ?? getTierByAmount(amountUSD);

export const formatUSD = (val: number) => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(val);
};
