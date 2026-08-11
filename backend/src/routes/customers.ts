import { Router } from 'express';
import { db } from '../db';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { v4 as uuidv4 } from 'uuid';

export const customersRouter = Router();
customersRouter.use(requireAuth);

const CUSTOMER_COLS = `id, name, disc_run, disc_two, disc_three_straight, disc_three_tote, disc_three_bottom,
  pay_run_top, pay_run_bottom, pay_two_top, pay_two_bottom, pay_three_straight, pay_three_tote, pay_three_bottom, active, created_at`;

customersRouter.get('/', (req, res) => {
  const customers = db.prepare(`SELECT ${CUSTOMER_COLS} FROM customers WHERE active = 1 ORDER BY name`).all();
  res.json(customers);
});

customersRouter.get('/all', (req, res) => {
  const customers = db.prepare(`SELECT ${CUSTOMER_COLS} FROM customers ORDER BY name`).all();
  res.json(customers);
});

customersRouter.get('/:id', (req, res) => {
  const c = db.prepare(`SELECT ${CUSTOMER_COLS} FROM customers WHERE id = ?`).get(req.params.id);
  if (!c) { res.status(404).json({ error: 'ไม่พบลูกค้า' }); return; }
  res.json(c);
});

customersRouter.post('/', (req, res) => {
  const body = req.body as any;
  if (!body.name) { res.status(400).json({ error: 'กรุณาระบุชื่อลูกค้า' }); return; }
  const existing = db.prepare('SELECT id FROM customers WHERE name = ?').get(body.name);
  if (existing) { res.status(409).json({ error: 'มีลูกค้าชื่อนี้อยู่แล้ว' }); return; }

  const id = uuidv4();
  db.prepare(`
    INSERT INTO customers (id, name, disc_run, disc_two, disc_three_straight, disc_three_tote, disc_three_bottom,
      pay_run_top, pay_run_bottom, pay_two_top, pay_two_bottom, pay_three_straight, pay_three_tote, pay_three_bottom, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    id, body.name,
    body.disc_run ?? 0, body.disc_two ?? 0, body.disc_three_straight ?? 0, body.disc_three_tote ?? 0, body.disc_three_bottom ?? 0,
    body.pay_run_top ?? 8000, body.pay_run_bottom ?? 7000, body.pay_two_top ?? 7000, body.pay_two_bottom ?? 6000,
    body.pay_three_straight ?? 50000, body.pay_three_tote ?? 10000, body.pay_three_bottom ?? 10000,
    Date.now()
  );
  const customer = db.prepare(`SELECT ${CUSTOMER_COLS} FROM customers WHERE id = ?`).get(id);
  logAudit('customer', id, 'create', null, customer, req.session.username!);
  res.status(201).json(customer);
});

customersRouter.put('/:id', (req, res) => {
  const before = db.prepare(`SELECT ${CUSTOMER_COLS} FROM customers WHERE id = ?`).get(req.params.id) as any;
  if (!before) { res.status(404).json({ error: 'ไม่พบลูกค้า' }); return; }
  const body = req.body as any;

  // อ่านค่า active จาก body ถ้าไม่มีส่งมาให้ใช้ค่าเดิมใน DB
  const activeValue = body.active !== undefined 
    ? (body.active === 1 || body.active === true ? 1 : 0) 
    : before.active;

  db.prepare(`
    UPDATE customers SET name=?, disc_run=?, disc_two=?, disc_three_straight=?, disc_three_tote=?, disc_three_bottom=?,
      pay_run_top=?, pay_run_bottom=?, pay_two_top=?, pay_two_bottom=?, pay_three_straight=?, pay_three_tote=?, pay_three_bottom=?,
      active=?
    WHERE id=?
  `).run(
    body.name ?? before.name, 
    body.disc_run ?? before.disc_run, 
    body.disc_two ?? before.disc_two, 
    body.disc_three_straight ?? before.disc_three_straight, 
    body.disc_three_tote ?? before.disc_three_tote, 
    body.disc_three_bottom ?? before.disc_three_bottom,
    body.pay_run_top ?? before.pay_run_top, 
    body.pay_run_bottom ?? before.pay_run_bottom, 
    body.pay_two_top ?? before.pay_two_top, 
    body.pay_two_bottom ?? before.pay_two_bottom, 
    body.pay_three_straight ?? before.pay_three_straight, 
    body.pay_three_tote ?? before.pay_three_tote, 
    body.pay_three_bottom ?? before.pay_three_bottom,
    activeValue,
    req.params.id
  );
  const after = db.prepare(`SELECT ${CUSTOMER_COLS} FROM customers WHERE id = ?`).get(req.params.id);
  logAudit('customer', req.params.id, 'update', before, after, req.session.username!);
  res.json(after);
});

customersRouter.delete('/:id', (req, res) => {
  const before = db.prepare('SELECT id, name FROM customers WHERE id = ?').get(req.params.id);
  if (!before) { res.status(404).json({ error: 'ไม่พบลูกค้า' }); return; }

  try {
    // ลบออกจากฐานข้อมูลถาวร
    db.prepare('DELETE FROM customers WHERE id = ?').run(req.params.id);
    logAudit('customer', req.params.id, 'delete', before, null, req.session.username!);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: 'ไม่สามารถลบได้ เนื่องจากมีประวัติการซื้อขายผูกอยู่กับลูกค้ารายนี้' });
  }
});