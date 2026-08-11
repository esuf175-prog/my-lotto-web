/**
 * Fixed-point arithmetic for monetary calculations.
 * All amounts are stored and passed as integers representing SATANG (baht * 100).
 * Rates are stored as integers * 100 (e.g. 20% = 2000, 85x = 8500).
 */

/** Convert baht to satang (storage unit) */
export function toSatang(baht: number): number {
  return Math.round(baht * 100);
}

/** Convert satang to baht for display */
export function toBaht(satang: number): number {
  return satang / 100;
}

/**
 * Calculate discount amount in satang.
 * discountPctX100: e.g. 20% stored as 2000
 */
export function calcDiscount(amountSatang: number, discountPctX100: number): number {
  // discount = amount * pct / 10000 (pct is *100, so divide by 10000)
  return Math.round((amountSatang * discountPctX100) / 10000);
}

/**
 * Calculate after-discount amount.
 */
export function calcAfterDiscount(amountSatang: number, discountPctX100: number): number {
  return amountSatang - calcDiscount(amountSatang, discountPctX100);
}

/**
 * Calculate payout amount.
 * payoutRateX100: e.g. 85x stored as 8500, 700x stored as 70000
 * isHalfPay: multiply by 0.5 additional
 */
export function calcPayout(amountSatang: number, payoutRateX100: number, isHalfPay: boolean): number {
  // payout = amount * rate / 100 (rate is x multiplier * 100)
  const full = Math.round((amountSatang * payoutRateX100) / 100);
  return isHalfPay ? Math.round(full / 2) : full;
}

/**
 * Calculate net result for dealer (profit/loss).
 * = afterDiscount - payout
 * Positive = profit, Negative = loss
 */
export function calcNetResult(afterDiscountSatang: number, payoutSatang: number): number {
  return afterDiscountSatang - payoutSatang;
}

/**
 * Format satang as Thai baht string
 */
export function formatBaht(satang: number): string {
  const baht = satang / 100;
  return new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(baht);
}

/** Get discount pct x100 for a given bet type from customer object */
export function getDiscountForType(
  betType: string,
  discounts: Record<string, number>
): number {
  const map: Record<string, string> = {
    run_top: 'disc_run',
    run_bottom: 'disc_run',
    two_top: 'disc_two',
    two_bottom: 'disc_two',
    three_straight: 'disc_three_straight',
    three_tote: 'disc_three_tote',
    three_bottom: 'disc_three_bottom',
  };
  return discounts[map[betType] ?? ''] ?? 0;
}

/** Get payout rate x100 for a given bet type from customer object */
export function getPayoutRateForType(
  betType: string,
  rates: Record<string, number>
): number {
  const map: Record<string, string> = {
    run_top: 'pay_run_top',
    run_bottom: 'pay_run_bottom',
    two_top: 'pay_two_top',
    two_bottom: 'pay_two_bottom',
    three_straight: 'pay_three_straight',
    three_tote: 'pay_three_tote',
    three_bottom: 'pay_three_bottom',
  };
  return rates[map[betType] ?? ''] ?? 0;
}
