import { Router } from 'express';
import { db, withTransaction } from '../db';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { validateBet } from '../services/validator';
import { toSatang } from '../services/calculator';
import { v4 as uuidv4 } from 'uuid';

export const betsRouter = Router();
betsRouter.use(requireAuth);

const VALID_BET_TYPES = ['run_top', 'run_bottom', 'two_top', 'two_bottom', 'three_straight', 'three_tote', 'three_bottom'];

const NUM_LENGTH: Record<string, number> = {
  run_top: 1, run_bottom: 1,
  two_top: 2, two_bottom: 2,
  three_straight: 3, three_tote: 3, three_bottom: 3,
};

betsRouter.get('/round/:roundId', (req, res) => {
  const bets = db.prepare(`
    SELECT b.*, c.name as customer_name
    FROM bet_entries b
    JOIN customers c ON b.customer_id = c.id
    WHERE b.round_id = ? AND b.deleted_at IS NULL
    ORDER BY b.created_at DESC
  `).all(req.params.roundId);
  res.json(bets);
});

betsRouter.get('/round/:roundId/customer/:customerId', (req, res) => {
  const bets = db.prepare(`
    SELECT * FROM bet_entries
    WHERE round_id = ? AND customer_id = ? AND deleted_at IS NULL
    ORDER BY created_at DESC
  `).all(req.params.roundId, req.params.customerId);
  res.json(bets);
});

betsRouter.get('/round/:roundId/group/:billGroupId', (req, res) => {
  const bets = db.prepare(`
    SELECT * FROM bet_entries
    WHERE round_id = ? AND bill_group_id = ? AND deleted_at IS NULL
    ORDER BY created_at ASC
  `).all(req.params.roundId, req.params.billGroupId);
  res.json(bets);
});

interface BetInput {
  roundId: string;
  customerId: string;
  billGroupId?: string;
  number: string;
  betType: string;
  amount: number;
}

function validateRoundAndCustomer(roundId: string, customerId: string, userRole: string | undefined, res: any): boolean {
  const round = db.prepare('SELECT status FROM lotto_rounds WHERE id = ?').get(roundId) as any;
  if (!round) { res.status(404).json({ error: 'ไม่พบงวด' }); return false; }
  if (round.status !== 'open' && userRole !== 'admin') {
    res.status(403).json({ error: 'งวดนี้ปิดรับแล้ว' }); return false;
  }
  const customer = db.prepare('SELECT id FROM customers WHERE id = ? AND active = 1').get(customerId);
  if (!customer) { res.status(404).json({ error: 'ไม่พบลูกค้า' }); return false; }
  return true;
}

betsRouter.post('/', (req, res) => {
  const body = req.body as BetInput;

  if (!body.roundId || !body.customerId || !body.number || !body.betType || !body.amount) {
    res.status(400).json({ error: 'ข้อมูลไม่ครบถ้วน' }); return;
  }
  if (!VALID_BET_TYPES.includes(body.betType)) {
    res.status(400).json({ error: 'ประเภทเดิมพันไม่ถูกต้อง' }); return;
  }
  if (body.amount <= 0) {
    res.status(400).json({ error: 'จำนวนเงินต้องมากกว่า 0' }); return;
  }
  if (body.number.length !== NUM_LENGTH[body.betType] || !/^\d+$/.test(body.number)) {
    res.status(400).json({ error: 'รูปแบบตัวเลขไม่ถูกต้อง' }); return;
  }
  if (!validateRoundAndCustomer(body.roundId, body.customerId, req.session.role, res)) return;

  const amountSatang = toSatang(body.amount);
  const validation = validateBet(body.roundId, body.betType, body.number, amountSatang);
  if (!validation.valid) {
    res.status(422).json({ error: validation.reason, validation }); return;
  }

  const id = uuidv4();
  const billGroupId = body.billGroupId || uuidv4();

  db.prepare(`
    INSERT INTO bet_entries (id, round_id, customer_id, bill_group_id, number, bet_type, amount, is_half_pay, created_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, body.roundId, body.customerId, billGroupId,
    body.number, body.betType, amountSatang,
    validation.isHalfPay ? 1 : 0,
    Date.now(), req.session.username!);

  const entry = db.prepare('SELECT * FROM bet_entries WHERE id = ?').get(id);
  logAudit('bet_entry', id, 'create', null, entry, req.session.username!);
  res.status(201).json({ ...entry, validation });
});

betsRouter.post('/bulk', (req, res) => {
  const { entries } = req.body as { entries: BetInput[] };
  if (!entries || !Array.isArray(entries) || entries.length === 0) {
    res.status(400).json({ error: 'ไม่มีรายการ' }); return;
  }

  const round = db.prepare('SELECT status FROM lotto_rounds WHERE id = ?').get(entries[0].roundId) as any;
  if (!round || (round.status !== 'open' && req.session.role !== 'admin')) {
    res.status(403).json({ error: 'งวดปิดรับแล้ว' }); return;
  }

  const billGroupId = uuidv4();
  const results: any[] = [];
  const errors: any[] = [];

  const insertStmt = db.prepare(`
    INSERT INTO bet_entries (id, round_id, customer_id, bill_group_id, number, bet_type, amount, is_half_pay, created_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  withTransaction(() => {
    for (const item of entries) {
      if (!VALID_BET_TYPES.includes(item.betType)) {
        errors.push({ ...item, error: 'ประเภทเดิมพันไม่ถูกต้อง' }); continue;
      }
      if (item.number.length !== NUM_LENGTH[item.betType] || !/^\d+$/.test(item.number)) {
        errors.push({ ...item, error: 'รูปแบบตัวเลขไม่ถูกต้อง' }); continue;
      }
      if (item.amount <= 0) {
        errors.push({ ...item, error: 'จำนวนเงินต้องมากกว่า 0' }); continue;
      }

      const amountSatang = toSatang(item.amount);
      const validation = validateBet(item.roundId, item.betType, item.number, amountSatang);
      if (!validation.valid) {
        errors.push({ ...item, error: validation.reason, validation }); continue;
      }

      const id = uuidv4();
      insertStmt.run(id, item.roundId, item.customerId, billGroupId,
        item.number, item.betType, amountSatang,
        validation.isHalfPay ? 1 : 0,
        Date.now(), req.session.username!);

      const entry = db.prepare('SELECT * FROM bet_entries WHERE id = ?').get(id);
      logAudit('bet_entry', id, 'create', null, entry, req.session.username!);
      results.push({ ...entry, validation });
    }
  });

  res.status(201).json({ results, errors, billGroupId });
});

betsRouter.delete('/:id', (req, res) => {
  const entry = db.prepare('SELECT * FROM bet_entries WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!entry) { res.status(404).json({ error: 'ไม่พบรายการ' }); return; }

  const round = db.prepare('SELECT status FROM lotto_rounds WHERE id = ?').get(entry.round_id) as any;
  if (round.status !== 'open' && req.session.role !== 'admin') {
    res.status(403).json({ error: 'ไม่สามารถลบบิลของงวดที่ปิดแล้ว' }); return;
  }

  db.prepare('UPDATE bet_entries SET deleted_at = ?, deleted_by = ? WHERE id = ?')
    .run(Date.now(), req.session.username!, req.params.id);
  logAudit('bet_entry', req.params.id, 'delete', entry, null, req.session.username!);
  res.json({ ok: true });
});

// Validate without saving
betsRouter.post('/validate', (req, res) => {
  const { roundId, betType, number, amount } = req.body as any;
  if (!roundId || !betType || !number || !amount) {
    res.status(400).json({ error: 'ข้อมูลไม่ครบ' }); return;
  }
  if (number.length !== NUM_LENGTH[betType] || !/^\d+$/.test(number)) {
    res.json({ valid: false, reason: 'รูปแบบตัวเลขไม่ถูกต้อง' }); return;
  }
  const amountSatang = toSatang(amount);
  const validation = validateBet(roundId, betType, number, amountSatang);
  res.json(validation);
});
