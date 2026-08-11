import { Router } from 'express';
import { db } from '../db';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { v4 as uuidv4 } from 'uuid';

export const bannedRouter = Router();
bannedRouter.use(requireAuth);

bannedRouter.get('/', (req, res) => {
  const { roundId } = req.query;
  let query = 'SELECT * FROM banned_numbers WHERE 1=1';
  const params: any[] = [];

  // Sanitise roundId ให้ถูกต้อง
  const validRoundId = (roundId && roundId !== 'null' && roundId !== 'undefined') ? String(roundId) : null;

  if (validRoundId) {
    query += ' AND (round_id IS NULL OR round_id = ?)';
    params.push(validRoundId);
  }

  query += ' ORDER BY rule_type, bet_type, number';
  res.json(db.prepare(query).all(...params));
});

bannedRouter.post('/', (req, res) => {
  const { roundId, betType, number, ruleType } = req.body as {
    roundId: string | null;
    betType: string;
    number: string;
    ruleType: 'banned' | 'half_pay';
  };

  if (!betType || !number || !ruleType) {
    res.status(400).json({ error: 'ข้อมูลไม่ครบ' }); return;
  }
  if (!['banned', 'half_pay'].includes(ruleType)) {
    res.status(400).json({ error: 'ประเภทกฎไม่ถูกต้อง' }); return;
  }

  // Sanitise roundId ก่อนนำไปประมวลผล
  const targetRoundId = (roundId && roundId !== 'null' && roundId !== 'undefined') ? String(roundId) : null;

  // แยก Query ระหว่างกรณี targetRoundId เป็น null และมีค่า
  let existing;
  if (!targetRoundId) {
    existing = db.prepare(
      'SELECT * FROM banned_numbers WHERE bet_type=? AND number=? AND rule_type=? AND round_id IS NULL'
    ).get(betType, number, ruleType);
  } else {
    existing = db.prepare(
      'SELECT * FROM banned_numbers WHERE bet_type=? AND number=? AND rule_type=? AND round_id=?'
    ).get(betType, number, ruleType, targetRoundId);
  }

  if (existing) {
    res.status(409).json({ error: 'กฎนี้มีอยู่แล้วในระบบ' }); return;
  }

  const id = uuidv4();

  db.prepare(
    'INSERT INTO banned_numbers (id, round_id, bet_type, number, rule_type, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, targetRoundId, betType, number, ruleType, Date.now(), req.session.username!);

  const created = db.prepare('SELECT * FROM banned_numbers WHERE id=?').get(id);
  logAudit('banned_number', id, 'create', null, created, req.session.username!);
  
  res.status(201).json(created);
});

bannedRouter.delete('/:id', (req, res) => {
  const record = db.prepare('SELECT * FROM banned_numbers WHERE id=?').get(req.params.id);
  if (!record) { res.status(404).json({ error: 'ไม่พบรายการ' }); return; }
  db.prepare('DELETE FROM banned_numbers WHERE id=?').run(req.params.id);
  logAudit('banned_number', req.params.id, 'delete', record, null, req.session.username!);
  res.json({ ok: true });
});