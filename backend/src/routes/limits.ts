import { Router } from 'express';
import { db } from '../db';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { toSatang } from '../services/calculator';
import { v4 as uuidv4 } from 'uuid';

export const limitsRouter = Router();
limitsRouter.use(requireAuth);

limitsRouter.get('/round/:roundId', (req, res) => {
  const limits = db.prepare('SELECT * FROM limit_settings WHERE round_id = ? ORDER BY bet_type, number').all(req.params.roundId);
  // Attach current totals
  const withTotals = (limits as any[]).map((l: any) => {
    const query = l.number
      ? db.prepare(`SELECT COALESCE(SUM(amount),0) as total FROM bet_entries WHERE round_id=? AND bet_type=? AND number=? AND deleted_at IS NULL`)
          .get(l.round_id, l.bet_type, l.number) as any
      : db.prepare(`SELECT COALESCE(SUM(amount),0) as total FROM bet_entries WHERE round_id=? AND bet_type=? AND deleted_at IS NULL`)
          .get(l.round_id, l.bet_type) as any;
    return { ...l, current_total: query.total };
  });
  res.json(withTotals);
});

limitsRouter.put('/round/:roundId', (req, res) => {
  const { betType, number, limitAmount } = req.body as { betType: string; number: string | null; limitAmount: number };
  const roundId = req.params.roundId;
  const limitSatang = toSatang(limitAmount);

  const existing = db.prepare('SELECT * FROM limit_settings WHERE round_id=? AND bet_type=? AND (number IS ? OR number=?)').get(roundId, betType, number, number) as any;
  if (existing) {
    const before = { ...existing };
    db.prepare('UPDATE limit_settings SET limit_amount=?, updated_at=? WHERE id=?').run(limitSatang, Date.now(), existing.id);
    const after = db.prepare('SELECT * FROM limit_settings WHERE id=?').get(existing.id);
    logAudit('limit', existing.id, 'update', before, after, req.session.username!);
    res.json(after);
  } else {
    const id = uuidv4();
    db.prepare('INSERT INTO limit_settings (id, round_id, bet_type, number, limit_amount, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, roundId, betType, number, limitSatang, Date.now());
    const created = db.prepare('SELECT * FROM limit_settings WHERE id=?').get(id);
    logAudit('limit', id, 'create', null, created, req.session.username!);
    res.status(201).json(created);
  }
});

limitsRouter.delete('/:id', (req, res) => {
  const limit = db.prepare('SELECT * FROM limit_settings WHERE id=?').get(req.params.id);
  if (!limit) { res.status(404).json({ error: 'ไม่พบการตั้งค่า' }); return; }
  db.prepare('DELETE FROM limit_settings WHERE id=?').run(req.params.id);
  logAudit('limit', req.params.id, 'delete', limit, null, req.session.username!);
  res.json({ ok: true });
});
