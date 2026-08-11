import { Router } from 'express';
import { db } from '../db';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { toSatang } from '../services/calculator';

export const uplineRouter = Router();
uplineRouter.use(requireAuth);

uplineRouter.get('/', (req, res) => {
  const settings = db.prepare('SELECT * FROM upline_settings ORDER BY bet_type').all();
  res.json(settings);
});

uplineRouter.put('/:betType', (req, res) => {
  const { betType } = req.params;
  const { discountPct, payoutRate } = req.body as { discountPct: number; payoutRate: number };

  const discX100 = Math.round(discountPct * 100);
  const rateX100 = Math.round(payoutRate * 100);

  const existing = db.prepare('SELECT * FROM upline_settings WHERE bet_type=?').get(betType) as any;
  if (existing) {
    const before = { ...existing };
    db.prepare('UPDATE upline_settings SET discount_pct=?, payout_rate=?, updated_at=? WHERE bet_type=?')
      .run(discX100, rateX100, Date.now(), betType);
    const after = db.prepare('SELECT * FROM upline_settings WHERE bet_type=?').get(betType);
    logAudit('upline_setting', existing.id, 'update', before, after, req.session.username!);
    res.json(after);
  } else {
    res.status(404).json({ error: 'ไม่พบประเภทนี้' });
  }
});

// ============================================================
// Cut-off summary: calculate what to send to upline
// ============================================================
uplineRouter.get('/cutoff/:roundId', (req, res) => {
  const roundId = req.params.roundId;

  // Get limits for this round
  const limits = db.prepare('SELECT * FROM limit_settings WHERE round_id=?').all(roundId) as any[];
  const uplineSettings = db.prepare('SELECT * FROM upline_settings').all() as any[];
  const uplineMap: Record<string, any> = {};
  for (const s of uplineSettings) uplineMap[s.bet_type] = s;

  const cutoffs: any[] = [];

  for (const limit of limits) {
    // Get total sold for this number/type
    const soldQuery = limit.number
      ? db.prepare('SELECT COALESCE(SUM(amount),0) as total FROM bet_entries WHERE round_id=? AND bet_type=? AND number=? AND deleted_at IS NULL')
          .get(roundId, limit.bet_type, limit.number) as any
      : db.prepare('SELECT COALESCE(SUM(amount),0) as total FROM bet_entries WHERE round_id=? AND bet_type=? AND deleted_at IS NULL')
          .get(roundId, limit.bet_type) as any;

    const sold = soldQuery.total;
    const over = sold - limit.limit_amount;

    if (over > 0) {
      const upline = uplineMap[limit.bet_type];
      // Amount to cut = over amount
      const cutAmount = over;
      // What we receive from upline after their discount
      const uplineDisc = upline ? upline.discount_pct : 0;
      const netReceive = Math.round(cutAmount * (1 - uplineDisc / 10000));
      // Potential payout to upline if winner
      const uplineRate = upline ? upline.payout_rate : 0;
      const potentialPayout = Math.round((cutAmount * uplineRate) / 100);

      cutoffs.push({
        betType: limit.bet_type,
        number: limit.number,
        limitAmount: limit.limit_amount,
        soldAmount: sold,
        overAmount: over,
        cutAmount,
        netReceive,
        potentialPayout,
        uplineDiscountPct: uplineDisc / 100,
        uplinePayoutRate: uplineRate / 100,
      });
    }
  }

  res.json(cutoffs);
});
