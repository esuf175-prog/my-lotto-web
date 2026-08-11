import { Router } from 'express';
import { db } from '../db';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../middleware/audit';

export const resultsRouter = Router();
resultsRouter.use(requireAuth);

resultsRouter.get('/:roundId', (req, res) => {
  const result = db.prepare('SELECT * FROM round_results WHERE round_id=?').get(req.params.roundId);
  if (!result) { res.status(404).json({ error: 'ยังไม่มีผลรางวัล' }); return; }
  res.json(result);
});

resultsRouter.post('/', (req, res) => {
  const body = req.body as {
    roundId: string;
    threeTop: string;
    threeTote1: string;
    threeTote2: string;
    threeBottom1: string;
    threeBottom2: string;
    twoTop: string;
    twoBottom: string;
  };

  // Validate fields
  if (!body.roundId || !body.threeTop || !body.twoTop || !body.twoBottom) {
    res.status(400).json({ error: 'ข้อมูลผลรางวัลไม่ครบ' }); return;
  }
  if (!/^\d{3}$/.test(body.threeTop)) { res.status(400).json({ error: '3 ตัวบนต้องเป็นตัวเลข 3 หลัก' }); return; }
  if (!/^\d{2}$/.test(body.twoTop) || !/^\d{2}$/.test(body.twoBottom)) {
    res.status(400).json({ error: '2 ตัวต้องเป็นตัวเลข 2 หลัก' }); return;
  }

  const round = db.prepare('SELECT * FROM lotto_rounds WHERE id=?').get(body.roundId) as any;
  if (!round) { res.status(404).json({ error: 'ไม่พบงวด' }); return; }

  const existing = db.prepare('SELECT round_id FROM round_results WHERE round_id=?').get(body.roundId);
  if (existing) {
    res.status(409).json({ error: 'มีผลรางวัลแล้ว ใช้ PUT เพื่ออัปเดต' }); return;
  }

  // twoTop derives from last 2 digits of threeTop if not overridden
  const twoTop = body.twoTop || body.threeTop.slice(1);

  db.prepare(`
    INSERT INTO round_results (round_id, three_top, three_tote_1, three_tote_2, three_bottom_1, three_bottom_2, two_top, two_bottom, recorded_at, recorded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(body.roundId, body.threeTop, body.threeTote1 || '', body.threeTote2 || '',
    body.threeBottom1 || '', body.threeBottom2 || '', twoTop, body.twoBottom,
    Date.now(), req.session.username!);

  const result = db.prepare('SELECT * FROM round_results WHERE round_id=?').get(body.roundId);
  logAudit('result', body.roundId, 'create', null, result, req.session.username!);
  res.status(201).json(result);
});

resultsRouter.put('/:roundId', (req, res) => {
  const body = req.body as any;
  const before = db.prepare('SELECT * FROM round_results WHERE round_id=?').get(req.params.roundId);
  if (!before) { res.status(404).json({ error: 'ยังไม่มีผลรางวัล ใช้ POST ก่อน' }); return; }

  if (!/^\d{3}$/.test(body.threeTop)) { res.status(400).json({ error: '3 ตัวบนต้องเป็นตัวเลข 3 หลัก' }); return; }

  const twoTop = body.twoTop || body.threeTop.slice(1);

  db.prepare(`
    UPDATE round_results SET three_top=?, three_tote_1=?, three_tote_2=?, three_bottom_1=?, three_bottom_2=?, two_top=?, two_bottom=?, updated_at=?
    WHERE round_id=?
  `).run(body.threeTop, body.threeTote1 || '', body.threeTote2 || '',
    body.threeBottom1 || '', body.threeBottom2 || '', twoTop, body.twoBottom,
    Date.now(), req.params.roundId);

  const after = db.prepare('SELECT * FROM round_results WHERE round_id=?').get(req.params.roundId);
  logAudit('result', req.params.roundId, 'update', before, after, req.session.username!);
  res.json(after);
});
