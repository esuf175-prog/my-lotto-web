import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db';
import { v4 as uuidv4 } from 'uuid';

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const { username, password } = req.body as { username: string; password: string };
  if (!username || !password) {
    res.status(400).json({ error: 'กรุณากรอก username และ password' });
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    return;
  }

  req.session.userId = user.id;
  req.session.username = user.username;
  req.session.role = user.role;
  res.json({ id: user.id, username: user.username, role: user.role });
});

authRouter.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

authRouter.get('/me', (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: 'ไม่ได้เข้าสู่ระบบ' });
    return;
  }
  res.json({ id: req.session.userId, username: req.session.username, role: req.session.role });
});

authRouter.post('/change-password', (req, res) => {
  if (!req.session.userId) { res.status(401).json({ error: 'ไม่ได้เข้าสู่ระบบ' }); return; }
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId) as any;
  if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
    res.status(401).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
    return;
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.session.userId);
  res.json({ ok: true });
});
