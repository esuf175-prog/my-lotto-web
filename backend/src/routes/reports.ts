import { Router } from 'express';
import { db } from '../db';
import { requireAuth } from '../middleware/auth';
import {
  calcAfterDiscount, calcPayout,
  getDiscountForType, getPayoutRateForType
} from '../services/calculator';

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

// ============================================================
// Summary: P&L by bet type for a round
// ============================================================
reportsRouter.get('/summary/:roundId', (req, res) => {
  const roundId = req.params.roundId;

  // Get all active bets
  const bets = db.prepare(`
    SELECT b.*, c.disc_run, c.disc_two, c.disc_three_straight, c.disc_three_tote, c.disc_three_bottom,
           c.pay_run_top, c.pay_run_bottom, c.pay_two_top, c.pay_two_bottom, c.pay_three_straight, c.pay_three_tote, c.pay_three_bottom
    FROM bet_entries b
    JOIN customers c ON b.customer_id = c.id
    WHERE b.round_id = ? AND b.deleted_at IS NULL
  `).all(roundId) as any[];

  const result = db.prepare('SELECT * FROM round_results WHERE round_id=?').get(roundId) as any;

  type Summary = { total: number; afterDiscount: number; payout: number };
  const groups: Record<string, Summary> = {
    two: { total: 0, afterDiscount: 0, payout: 0 },
    three: { total: 0, afterDiscount: 0, payout: 0 },
    run: { total: 0, afterDiscount: 0, payout: 0 },
  };

  const groupMap: Record<string, string> = {
    run_top: 'run', run_bottom: 'run',
    two_top: 'two', two_bottom: 'two',
    three_straight: 'three', three_tote: 'three', three_bottom: 'three',
  };

  for (const bet of bets) {
    const discounts = {
      disc_run: bet.disc_run, disc_two: bet.disc_two,
      disc_three_straight: bet.disc_three_straight,
      disc_three_tote: bet.disc_three_tote,
      disc_three_bottom: bet.disc_three_bottom,
    };
    const rates = {
      pay_run_top: bet.pay_run_top, pay_run_bottom: bet.pay_run_bottom,
      pay_two_top: bet.pay_two_top, pay_two_bottom: bet.pay_two_bottom,
      pay_three_straight: bet.pay_three_straight,
      pay_three_tote: bet.pay_three_tote,
      pay_three_bottom: bet.pay_three_bottom,
    };
    const disc = getDiscountForType(bet.bet_type, discounts);
    const rate = getPayoutRateForType(bet.bet_type, rates);
    const afterDisc = calcAfterDiscount(bet.amount, disc);
    const group = groupMap[bet.bet_type] || 'run';
    groups[group].total += bet.amount;
    groups[group].afterDiscount += afterDisc;

    if (result) {
      const isWinner = checkWinner(bet.bet_type, bet.number, result);
      if (isWinner) {
        groups[group].payout += calcPayout(bet.amount, rate, bet.is_half_pay === 1);
      }
    }
  }

  const all = { total: 0, afterDiscount: 0, payout: 0 };
  for (const g of Object.values(groups)) {
    all.total += g.total;
    all.afterDiscount += g.afterDiscount;
    all.payout += g.payout;
  }

  res.json({
    two: { ...groups.two, net: groups.two.afterDiscount - groups.two.payout },
    three: { ...groups.three, net: groups.three.afterDiscount - groups.three.payout },
    run: { ...groups.run, net: groups.run.afterDiscount - groups.run.payout },
    all: { ...all, net: all.afterDiscount - all.payout },
  });
});

// ============================================================
// Customer summary for a round
// ============================================================
reportsRouter.get('/customers/:roundId', (req, res) => {
  const roundId = req.params.roundId;
  const bets = db.prepare(`
    SELECT b.*, c.name as customer_name,
           c.disc_run, c.disc_two, c.disc_three_straight, c.disc_three_tote, c.disc_three_bottom,
           c.pay_run_top, c.pay_run_bottom, c.pay_two_top, c.pay_two_bottom, c.pay_three_straight, c.pay_three_tote, c.pay_three_bottom
    FROM bet_entries b
    JOIN customers c ON b.customer_id = c.id
    WHERE b.round_id = ? AND b.deleted_at IS NULL
  `).all(roundId) as any[];

  const result = db.prepare('SELECT * FROM round_results WHERE round_id=?').get(roundId) as any;

  const customerMap: Record<string, any> = {};
  for (const bet of bets) {
    if (!customerMap[bet.customer_id]) {
      customerMap[bet.customer_id] = {
        customerId: bet.customer_id,
        customerName: bet.customer_name,
        total: 0, afterDiscount: 0, payout: 0,
      };
    }
    const cm = customerMap[bet.customer_id];
    const discounts = { disc_run: bet.disc_run, disc_two: bet.disc_two, disc_three_straight: bet.disc_three_straight, disc_three_tote: bet.disc_three_tote, disc_three_bottom: bet.disc_three_bottom };
    const rates = { pay_run_top: bet.pay_run_top, pay_run_bottom: bet.pay_run_bottom, pay_two_top: bet.pay_two_top, pay_two_bottom: bet.pay_two_bottom, pay_three_straight: bet.pay_three_straight, pay_three_tote: bet.pay_three_tote, pay_three_bottom: bet.pay_three_bottom };
    const disc = getDiscountForType(bet.bet_type, discounts);
    const rate = getPayoutRateForType(bet.bet_type, rates);
    cm.total += bet.amount;
    cm.afterDiscount += calcAfterDiscount(bet.amount, disc);
    if (result && checkWinner(bet.bet_type, bet.number, result)) {
      cm.payout += calcPayout(bet.amount, rate, bet.is_half_pay === 1);
    }
  }

  const customers = Object.values(customerMap).map((c: any) => ({
    ...c, net: c.afterDiscount - c.payout,
  }));

  res.json(customers);
});

// ============================================================
// Winners: all winning bets for a round
// ============================================================
reportsRouter.get('/winners/:roundId', (req, res) => {
  const roundId = req.params.roundId;
  const result = db.prepare('SELECT * FROM round_results WHERE round_id=?').get(roundId) as any;
  if (!result) { res.json([]); return; }

  const bets = db.prepare(`
    SELECT b.*, c.name as customer_name,
           c.pay_run_top, c.pay_run_bottom, c.pay_two_top, c.pay_two_bottom, c.pay_three_straight, c.pay_three_tote, c.pay_three_bottom
    FROM bet_entries b
    JOIN customers c ON b.customer_id = c.id
    WHERE b.round_id = ? AND b.deleted_at IS NULL
  `).all(roundId) as any[];

  const winners: any[] = [];
  for (const bet of bets) {
    if (checkWinner(bet.bet_type, bet.number, result)) {
      const rates = { pay_run_top: bet.pay_run_top, pay_run_bottom: bet.pay_run_bottom, pay_two_top: bet.pay_two_top, pay_two_bottom: bet.pay_two_bottom, pay_three_straight: bet.pay_three_straight, pay_three_tote: bet.pay_three_tote, pay_three_bottom: bet.pay_three_bottom };
      const rate = getPayoutRateForType(bet.bet_type, rates);
      const payout = calcPayout(bet.amount, rate, bet.is_half_pay === 1);
      winners.push({ ...bet, payout });
    }
  }
  res.json(winners);
});

// ============================================================
// Pivot: number breakdown for a round
// ============================================================
reportsRouter.get('/pivot/:roundId', (req, res) => {
  const roundId = req.params.roundId;
  const bets = db.prepare(`
    SELECT number, bet_type, SUM(amount) as total
    FROM bet_entries
    WHERE round_id = ? AND deleted_at IS NULL
    GROUP BY number, bet_type
    ORDER BY bet_type, number
  `).all(roundId);

  // Get limits for comparison
  const limits = db.prepare('SELECT * FROM limit_settings WHERE round_id=?').all(roundId) as any[];
  const banned = db.prepare('SELECT * FROM banned_numbers WHERE round_id=? OR round_id IS NULL').all(roundId) as any[];

  res.json({ bets, limits, banned });
});

// ============================================================
// Helper: check if a bet wins given results
// ============================================================
function checkWinner(betType: string, number: string, result: any): boolean {
  switch (betType) {
    case 'three_straight': return number === result.three_top;
    case 'three_tote': {
      // Any permutation matches three_tote_1 or three_tote_2
      const sorted = number.split('').sort().join('');
      const t1 = result.three_tote_1.split('').sort().join('');
      const t2 = result.three_tote_2.split('').sort().join('');
      return sorted === t1 || sorted === t2;
    }
    case 'three_bottom':
      return number === result.three_bottom_1 || number === result.three_bottom_2;
    case 'two_top': return number === result.two_top;
    case 'two_bottom': return number === result.two_bottom;
    case 'run_top': return result.two_top.includes(number) || result.three_top.includes(number);
    case 'run_bottom': return result.two_bottom.includes(number);
    default: return false;
  }
}
