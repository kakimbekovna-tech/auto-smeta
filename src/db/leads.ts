import { getDb } from "./database.js";

export type LeadStatus = "new" | "in_progress" | "done" | "rejected";

export interface LeadRow {
  id: number;
  leadNumber: string;
  telegramUserId: number;
  username: string | null;
  clientName: string;
  phone: string;
  serviceId: string | null;
  serviceTitle: string;
  customAnswer: string | null;
  comment: string | null;
  estimatedPriceText: string | null;
  photoFileId: string | null;
  status: LeadStatus;
  takenByManager: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLeadInput {
  telegramUserId: number;
  username?: string;
  clientName: string;
  phone: string;
  serviceId?: string;
  serviceTitle: string;
  customAnswer?: string;
  comment?: string;
  estimatedPriceText?: string;
  photoFileId?: string;
}

type LeadDbRow = {
  id: number;
  lead_number: string;
  telegram_user_id: number;
  username: string | null;
  client_name: string;
  phone: string;
  service_id: string | null;
  service_title: string;
  custom_answer: string | null;
  comment: string | null;
  estimated_price_text: string | null;
  photo_file_id: string | null;
  status: LeadStatus;
  taken_by_manager: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(row: LeadDbRow): LeadRow {
  return {
    id: row.id,
    leadNumber: row.lead_number,
    telegramUserId: row.telegram_user_id,
    username: row.username,
    clientName: row.client_name,
    phone: row.phone,
    serviceId: row.service_id,
    serviceTitle: row.service_title,
    customAnswer: row.custom_answer,
    comment: row.comment,
    estimatedPriceText: row.estimated_price_text,
    photoFileId: row.photo_file_id,
    status: row.status,
    takenByManager: row.taken_by_manager,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SELECT_FIELDS = `
  id, lead_number, telegram_user_id, username, client_name, phone,
  service_id, service_title, custom_answer, comment, estimated_price_text,
  photo_file_id, status, taken_by_manager, created_at, updated_at
`;

export function createLead(input: CreateLeadInput): LeadRow {
  const db = getDb();
  const now = new Date().toISOString();
  // Уникальный временный номер: параллельные INSERT не сталкиваются на UNIQUE(lead_number)
  const tempNumber = `#tmp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

  const runInsert = db.prepare(`
    INSERT INTO leads (
      lead_number, telegram_user_id, username, client_name, phone,
      service_id, service_title, custom_answer, comment, estimated_price_text,
      photo_file_id, status, taken_by_manager, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', NULL, ?, ?
    )
  `);

  const assignNumber = db.prepare(`UPDATE leads SET lead_number = ? WHERE id = ?`);

  let id = 0;
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = runInsert.run(
      tempNumber,
      input.telegramUserId,
      input.username ?? null,
      input.clientName,
      input.phone,
      input.serviceId ?? null,
      input.serviceTitle,
      input.customAnswer ?? null,
      input.comment ?? null,
      input.estimatedPriceText ?? null,
      input.photoFileId ?? null,
      now,
      now,
    );

    id = Number(result.lastInsertRowid);
    assignNumber.run(`#${100 + id}`, id);
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore
    }
    throw error;
  }

  const row = getLeadById(id);
  if (!row) {
    throw new Error(`Не удалось прочитать созданный лид id=${id}`);
  }
  return row;
}

export function getLeadById(id: number): LeadRow | null {
  const row = getDb()
    .prepare(`SELECT ${SELECT_FIELDS} FROM leads WHERE id = ?`)
    .get(id) as LeadDbRow | undefined;
  return row ? mapRow(row) : null;
}

export function updateLeadStatus(
  id: number,
  status: LeadStatus,
  takenByManager?: string | null,
): LeadRow | null {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `
      UPDATE leads
      SET status = ?,
          taken_by_manager = COALESCE(?, taken_by_manager),
          updated_at = ?
      WHERE id = ?
    `,
    )
    .run(status, takenByManager ?? null, now, id);
  return getLeadById(id);
}

/**
 * Атомарно «взять» заявку: только если ещё new (или in_progress без ответственного).
 * Возвращает null, если уже забрал другой менеджер.
 */
export function tryTakeLead(id: number, manager: string): LeadRow | null {
  const now = new Date().toISOString();
  const result = getDb()
    .prepare(
      `
      UPDATE leads
      SET status = 'in_progress',
          taken_by_manager = ?,
          updated_at = ?
      WHERE id = ?
        AND (
          status = 'new'
          OR (status = 'in_progress' AND (taken_by_manager IS NULL OR taken_by_manager = ''))
        )
    `,
    )
    .run(manager, now, id);

  if (Number(result.changes) === 0) {
    return null;
  }
  return getLeadById(id);
}

export function getLastLeadByUser(telegramUserId: number): LeadRow | null {
  const row = getDb()
    .prepare(
      `
      SELECT ${SELECT_FIELDS}
      FROM leads
      WHERE telegram_user_id = ?
      ORDER BY id DESC
      LIMIT 1
    `,
    )
    .get(telegramUserId) as LeadDbRow | undefined;
  return row ? mapRow(row) : null;
}

export function listAllLeads(): LeadRow[] {
  const rows = getDb()
    .prepare(
      `
      SELECT ${SELECT_FIELDS}
      FROM leads
      ORDER BY id ASC
    `,
    )
    .all() as LeadDbRow[];
  return rows.map(mapRow);
}

export interface LeadStats {
  total: number;
  today: number;
  last7Days: number;
  byStatus: Record<LeadStatus, number>;
  topServices: Array<{ title: string; count: number }>;
}

export function getLeadStats(): LeadStats {
  const db = getDb();
  const total = Number(
    (db.prepare(`SELECT COUNT(*) AS c FROM leads`).get() as { c: number }).c,
  );

  // created_at в UTC ISO; «сегодня» — календарный день Asia/Almaty (UTC+5, без DST)
  const dayAlmaty = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Almaty",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const todayStartUtc = new Date(`${dayAlmaty}T00:00:00+05:00`).toISOString();
  const weekStartUtc = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const today = Number(
    (
      db
        .prepare(
          `
        SELECT COUNT(*) AS c FROM leads
        WHERE created_at >= ?
      `,
        )
        .get(todayStartUtc) as { c: number }
    ).c,
  );

  const last7Days = Number(
    (
      db
        .prepare(
          `
        SELECT COUNT(*) AS c FROM leads
        WHERE created_at >= ?
      `,
        )
        .get(weekStartUtc) as { c: number }
    ).c,
  );

  const statusRows = db
    .prepare(
      `
      SELECT status, COUNT(*) AS c
      FROM leads
      GROUP BY status
    `,
    )
    .all() as Array<{ status: LeadStatus; c: number }>;

  const byStatus: Record<LeadStatus, number> = {
    new: 0,
    in_progress: 0,
    done: 0,
    rejected: 0,
  };
  for (const row of statusRows) {
    byStatus[row.status] = Number(row.c);
  }

  const topServices = (
    db
      .prepare(
        `
      SELECT service_title AS title, COUNT(*) AS c
      FROM leads
      GROUP BY service_title
      ORDER BY c DESC
      LIMIT 3
    `,
      )
      .all() as Array<{ title: string; c: number }>
  ).map((row) => ({ title: row.title, count: Number(row.c) }));

  return { total, today, last7Days, byStatus, topServices };
}
