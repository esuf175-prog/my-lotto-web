/**
 * Database layer using Node.js built-in node:sqlite (stable in Node.js 24+).
 * No native compilation required.
 */
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../data/lotto.db');

// Ensure data directory exists
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and foreign keys
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

/**
 * Helper: run a function inside a BEGIN/COMMIT transaction.
 * Rolls back on error.
 */
export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lotto_rounds (
      id TEXT PRIMARY KEY,
      round_date TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'open',
      created_at INTEGER NOT NULL,
      created_by TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      disc_run INTEGER NOT NULL DEFAULT 0,
      disc_two INTEGER NOT NULL DEFAULT 0,
      disc_three_straight INTEGER NOT NULL DEFAULT 0,
      disc_three_tote INTEGER NOT NULL DEFAULT 0,
      disc_three_bottom INTEGER NOT NULL DEFAULT 0,
      pay_run_top INTEGER NOT NULL DEFAULT 8000,
      pay_run_bottom INTEGER NOT NULL DEFAULT 7000,
      pay_two_top INTEGER NOT NULL DEFAULT 7000,
      pay_two_bottom INTEGER NOT NULL DEFAULT 6000,
      pay_three_straight INTEGER NOT NULL DEFAULT 50000,
      pay_three_tote INTEGER NOT NULL DEFAULT 10000,
      pay_three_bottom INTEGER NOT NULL DEFAULT 10000,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bet_entries (
      id TEXT PRIMARY KEY,
      round_id TEXT NOT NULL REFERENCES lotto_rounds(id),
      customer_id TEXT NOT NULL REFERENCES customers(id),
      bill_group_id TEXT NOT NULL,
      number TEXT NOT NULL,
      bet_type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      is_half_pay INTEGER NOT NULL DEFAULT 0,
      deleted_at INTEGER,
      deleted_by TEXT,
      created_at INTEGER NOT NULL,
      created_by TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_bet_entries_round ON bet_entries(round_id);
    CREATE INDEX IF NOT EXISTS idx_bet_entries_customer ON bet_entries(customer_id, round_id);
    CREATE INDEX IF NOT EXISTS idx_bet_entries_number ON bet_entries(round_id, number, bet_type);

    CREATE TABLE IF NOT EXISTS limit_settings (
      id TEXT PRIMARY KEY,
      round_id TEXT NOT NULL REFERENCES lotto_rounds(id),
      bet_type TEXT NOT NULL,
      number TEXT,
      limit_amount INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER,
      UNIQUE(round_id, bet_type, number)
    );

    CREATE TABLE IF NOT EXISTS banned_numbers (
      id TEXT PRIMARY KEY,
      round_id TEXT,
      bet_type TEXT NOT NULL,
      number TEXT NOT NULL,
      rule_type TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      created_by TEXT NOT NULL,
      UNIQUE(round_id, bet_type, number, rule_type)
    );

    CREATE TABLE IF NOT EXISTS round_results (
      round_id TEXT PRIMARY KEY REFERENCES lotto_rounds(id),
      three_top TEXT NOT NULL,
      three_tote_1 TEXT NOT NULL DEFAULT '',
      three_tote_2 TEXT NOT NULL DEFAULT '',
      three_bottom_1 TEXT NOT NULL DEFAULT '',
      three_bottom_2 TEXT NOT NULL DEFAULT '',
      two_top TEXT NOT NULL,
      two_bottom TEXT NOT NULL,
      recorded_at INTEGER NOT NULL,
      updated_at INTEGER,
      recorded_by TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS upline_settings (
      id TEXT PRIMARY KEY,
      bet_type TEXT NOT NULL UNIQUE,
      discount_pct INTEGER NOT NULL DEFAULT 0,
      payout_rate INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      before_value TEXT,
      after_value TEXT,
      performed_by TEXT NOT NULL,
      performed_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
  `);

  // Seed default admin user if not exists
  const adminExists = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!adminExists) {
    const hash = bcrypt.hashSync('admin1234', 10);
    db.prepare('INSERT INTO users (id, username, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(uuidv4(), 'admin', hash, 'admin', Date.now());
    console.log('✅ Created default admin user (username: admin, password: admin1234)');
  }

  // Seed default upline settings
  const uplineExists = db.prepare('SELECT id FROM upline_settings LIMIT 1').get();
  if (!uplineExists) {
    const betTypes = [
      { type: 'run_top', disc: 0, pay: 8000 },
      { type: 'run_bottom', disc: 0, pay: 7000 },
      { type: 'two_top', disc: 2000, pay: 7000 },
      { type: 'two_bottom', disc: 2000, pay: 6000 },
      { type: 'three_straight', disc: 2000, pay: 50000 },
      { type: 'three_tote', disc: 2000, pay: 10000 },
      { type: 'three_bottom', disc: 2000, pay: 10000 },
    ];
    const stmt = db.prepare('INSERT INTO upline_settings (id, bet_type, discount_pct, payout_rate, updated_at) VALUES (?, ?, ?, ?, ?)');
    for (const bt of betTypes) {
      stmt.run(uuidv4(), bt.type, bt.disc, bt.pay, Date.now());
    }
  }
}
