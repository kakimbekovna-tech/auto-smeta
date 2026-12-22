import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { env } from "../config/env.js";

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!db) {
    throw new Error("База данных ещё не инициализирована. Вызовите initDatabase().");
  }
  return db;
}

export function initDatabase(dbPath = env.dbPath): DatabaseSync {
  const absolute = path.resolve(dbPath);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });

  db = new DatabaseSync(absolute);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_number TEXT NOT NULL UNIQUE,
      telegram_user_id INTEGER NOT NULL,
      username TEXT,
      client_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      service_id TEXT,
      service_title TEXT NOT NULL,
      custom_answer TEXT,
      comment TEXT,
      estimated_price_text TEXT,
      photo_file_id TEXT,
      status TEXT NOT NULL DEFAULT 'new'
        CHECK (status IN ('new', 'in_progress', 'done', 'rejected')),
      taken_by_manager TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_leads_telegram_user_id ON leads(telegram_user_id);
    CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at);
    CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);

    CREATE TABLE IF NOT EXISTS sessions (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_updated_at ON sessions(updated_at);
  `);

  return db;
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}
