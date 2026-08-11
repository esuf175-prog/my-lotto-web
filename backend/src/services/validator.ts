import { db } from '../db';

export interface ValidationResult {
  valid: boolean;
  banned: boolean;
  isHalfPay: boolean;
  overLimit: boolean;
  remaining: number | null;
  limitAmount: number | null;
  reason?: string;
}

export function validateBet(
  roundId: string,
  betType: string,
  number: string,
  amountSatang: number
): ValidationResult {
  // Check banned/half-pay (both permanent null round_id, and round-specific)
  const banned = db.prepare(`
    SELECT rule_type FROM banned_numbers
    WHERE bet_type = ? AND number = ?
      AND (round_id IS NULL OR round_id = ?)
    LIMIT 1
  `).get(betType, number, roundId) as { rule_type: string } | undefined;

  if (banned && banned.rule_type === 'banned') {
    return {
      valid: false, banned: true, isHalfPay: false,
      overLimit: false, remaining: null, limitAmount: null,
      reason: 'เลขนี้ไม่รับ',
    };
  }

  const isHalfPay = !!(banned && banned.rule_type === 'half_pay');

  // Check specific-number limit first, then blanket
  const specificLimit = db.prepare(`
    SELECT limit_amount FROM limit_settings
    WHERE round_id = ? AND bet_type = ? AND number = ?
  `).get(roundId, betType, number) as { limit_amount: number } | undefined;

  const blanketLimit = db.prepare(`
    SELECT limit_amount FROM limit_settings
    WHERE round_id = ? AND bet_type = ? AND number IS NULL
  `).get(roundId, betType) as { limit_amount: number } | undefined;

  const limitAmount = specificLimit?.limit_amount ?? blanketLimit?.limit_amount ?? null;

  if (limitAmount !== null) {
    const existing = db.prepare(`
      SELECT CAST(COALESCE(SUM(amount), 0) AS INTEGER) as total
      FROM bet_entries
      WHERE round_id = ? AND bet_type = ? AND number = ? AND deleted_at IS NULL
    `).get(roundId, betType, number) as { total: number };

    const remaining = limitAmount - existing.total;
    if (amountSatang > remaining) {
      return {
        valid: false, banned: false, isHalfPay,
        overLimit: true, remaining, limitAmount,
        reason: `เกินวงเงิน (คงเหลือ ${(remaining / 100).toFixed(0)} บาท)`,
      };
    }
    return {
      valid: true, banned: false, isHalfPay,
      overLimit: false, remaining: remaining - amountSatang, limitAmount,
    };
  }

  return {
    valid: true, banned: false, isHalfPay,
    overLimit: false, remaining: null, limitAmount: null,
  };
}
