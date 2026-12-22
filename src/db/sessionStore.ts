import type { StorageAdapter } from "grammy";
import { getDb } from "./database.js";
import type { SessionData } from "../types/session.js";
import { resetLeadDraft } from "../types/session.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isSessionData(value: unknown): value is SessionData {
  if (!value || typeof value !== "object") return false;
  const draft = (value as SessionData).leadDraft;
  return Boolean(draft && typeof draft === "object" && typeof draft.step === "string");
}

function emptySession(): SessionData {
  return { leadDraft: resetLeadDraft() };
}

/** Персистентное хранилище сессий grammY в той же SQLite, что и лиды. */
export function createSqliteSessionStore(): StorageAdapter<SessionData> {
  return {
    async read(key) {
      const db = getDb();
      const row = db
        .prepare(`SELECT value, updated_at FROM sessions WHERE key = ?`)
        .get(key) as { value: string; updated_at: string } | undefined;

      if (!row) return undefined;

      const age = Date.now() - new Date(row.updated_at).getTime();
      if (age > SESSION_TTL_MS) {
        db.prepare(`DELETE FROM sessions WHERE key = ?`).run(key);
        return undefined;
      }

      try {
        const parsed: unknown = JSON.parse(row.value);
        if (!isSessionData(parsed)) {
          return emptySession();
        }
        return parsed;
      } catch {
        db.prepare(`DELETE FROM sessions WHERE key = ?`).run(key);
        return undefined;
      }
    },

    async write(key, value) {
      const now = new Date().toISOString();
      getDb()
        .prepare(
          `
          INSERT INTO sessions (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at
        `,
        )
        .run(key, JSON.stringify(value), now);
    },

    async delete(key) {
      getDb().prepare(`DELETE FROM sessions WHERE key = ?`).run(key);
    },
  };
}

/** Периодическая уборка просроченных черновиков. */
export function pruneExpiredSessions(): number {
  const cutoff = new Date(Date.now() - SESSION_TTL_MS).toISOString();
  const result = getDb()
    .prepare(`DELETE FROM sessions WHERE updated_at < ?`)
    .run(cutoff);
  return Number(result.changes);
}
