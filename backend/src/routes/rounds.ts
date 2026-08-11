import { Router } from 'express';
import { db } from '../db';
import { requireAuth } from '../middleware/auth';
import { v4 as uuidv4 } from 'uuid';

export const roundsRouter = Router();

roundsRouter.use(requireAuth);

// ดึงรายการงวดทั้งหมด
roundsRouter.get('/', (req, res) => {
  const rounds = db.prepare('SELECT * FROM lotto_rounds ORDER BY round_date DESC').all();
  res.json(rounds);
});

// ดึงงวดปัจจุบันที่กำลังเปิด
roundsRouter.get('/current', (req, res) => {
  const round = db.prepare("SELECT * FROM lotto_rounds WHERE status = 'open' ORDER BY round_date DESC LIMIT 1").get();
  res.json(round || null);
});

// ดึงข้อมูลรายงวด
roundsRouter.get('/:id', (req, res) => {
  const round = db.prepare('SELECT * FROM lotto_rounds WHERE id = ?').get(req.params.id);
  if (!round) { res.status(404).json({ error: 'ไม่พบงวด' }); return; }
  res.json(round);
});

// เปิดงวดใหม่ (Admin เท่านั้น)
roundsRouter.post('/', (req, res) => {
  if (req.session.role !== 'admin') { res.status(403).json({ error: 'ไม่มีสิทธิ์' }); return; }
  const { roundDate } = req.body as { roundDate: string };
  if (!roundDate || !/^\d{4}-\d{2}-\d{2}$/.test(roundDate)) {
    res.status(400).json({ error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' });
    return;
  }
  const existing = db.prepare('SELECT id FROM lotto_rounds WHERE round_date = ?').get(roundDate);
  if (existing) { res.status(409).json({ error: 'งวดนี้มีอยู่แล้ว' }); return; }

  const id = uuidv4();
  db.prepare('INSERT INTO lotto_rounds (id, round_date, status, created_at, created_by) VALUES (?, ?, ?, ?, ?)')
    .run(id, roundDate, 'open', Date.now(), req.session.username!);
  const round = db.prepare('SELECT * FROM lotto_rounds WHERE id = ?').get(id);
  res.status(201).json(round);
});

// ปิดงวด (Admin เท่านั้น)
roundsRouter.patch('/:id/close', (req, res) => {
  if (req.session.role !== 'admin') { res.status(403).json({ error: 'ไม่มีสิทธิ์' }); return; }
  db.prepare("UPDATE lotto_rounds SET status = 'closed' WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

// เปิดงวดอีกครั้ง (Admin เท่านั้น)
roundsRouter.patch('/:id/reopen', (req, res) => {
  if (req.session.role !== 'admin') { res.status(403).json({ error: 'ไม่มีสิทธิ์' }); return; }
  db.prepare("UPDATE lotto_rounds SET status = 'open' WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

// ลบงวด (Admin เท่านั้น)
// ลบงวด (Admin เท่านั้น)
roundsRouter.delete('/:id', (req, res) => {
  if (req.session.role !== 'admin') {
    res.status(403).json({ error: 'ไม่มีสิทธิ์ทำรายการนี้' });
    return;
  }

  const { id } = req.params;

  const round = db.prepare('SELECT * FROM lotto_rounds WHERE id = ?').get(id);
  if (!round) {
    res.status(404).json({ error: 'ไม่พบงวดที่ต้องการลบ' });
    return;
  }

  try {
    // 1. ปิดการเช็ก Foreign Key ชั่วคราว
    db.prepare('PRAGMA foreign_keys = OFF;').run();
    db.prepare('BEGIN TRANSACTION;').run();

    // 2. ลบรายการแทง (bets)
    try { db.prepare('DELETE FROM bets WHERE round_id = ?').run(id); } catch (e) {
      try { db.prepare('DELETE FROM bets WHERE roundId = ?').run(id); } catch (e2) {}
    }

    // 3. ลบบิล (bills)
    try { db.prepare('DELETE FROM bills WHERE round_id = ?').run(id); } catch (e) {
      try { db.prepare('DELETE FROM bills WHERE roundId = ?').run(id); } catch (e2) {}
    }

    // 4. ลบงวดหวย
    db.prepare('DELETE FROM lotto_rounds WHERE id = ?').run(id);

    // 5. บันทึกข้อมูล
    db.prepare('COMMIT;').run();

    res.json({ ok: true, message: 'ลบงวดเรียบร้อยแล้ว' });
  } catch (error: any) {
    try { db.prepare('ROLLBACK;').run(); } catch (e) {}
    console.error('Delete round error:', error);
    res.status(500).json({ error: error?.message || 'เกิดข้อผิดพลาดในการลบงวด' });
  } finally {
    // 6. เปิดการเช็ก Foreign Key กลับคืนมาเสมอ
    try { db.prepare('PRAGMA foreign_keys = ON;').run(); } catch (e) {}
  }
});