export interface DepositBonusTier {
  depositAmount: number;
  bonusAmount: number;
  label: string;
}

export const DEPOSIT_BONUS_TIERS: DepositBonusTier[] = [
  { depositAmount: 100, bonusAmount: 28, label: '₹100' },
  { depositAmount: 200, bonusAmount: 56, label: '₹200' },
  { depositAmount: 300, bonusAmount: 80, label: '₹300' },
  { depositAmount: 500, bonusAmount: 100, label: '₹500' },
  { depositAmount: 1000, bonusAmount: 200, label: '₹1,000' },
  { depositAmount: 2000, bonusAmount: 350, label: '₹2,000' },
  { depositAmount: 3000, bonusAmount: 500, label: '₹3,000' },
  { depositAmount: 5000, bonusAmount: 1250, label: '₹5,000' },
];

export function getDepositBonusForAmount(amount: number): number {
  const num = Number(amount);
  if (!Number.isFinite(num) || num < 100) return 0;
  let matched = 0;
  for (const tier of DEPOSIT_BONUS_TIERS) {
    if (num >= tier.depositAmount) {
      matched = tier.bonusAmount;
    }
  }
  return matched;
}
