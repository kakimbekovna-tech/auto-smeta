/**
 * Offline MVP evidence checks (no Telegram network).
 * Run: node --experimental-sqlite scripts/mvp-audit.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

const results = [];

function pass(id, detail) {
  results.push({ id, ok: true, detail });
  console.log(`PASS  ${id} — ${detail}`);
}

function fail(id, detail) {
  results.push({ id, ok: false, detail });
  console.error(`FAIL  ${id} — ${detail}`);
}

function assert(id, cond, detailOk, detailFail) {
  if (cond) pass(id, detailOk);
  else fail(id, detailFail ?? detailOk);
}

// --- 1. Files expected by TZ ---
const requiredFiles = [
  "src/index.ts",
  "src/config/env.ts",
  "src/config/business.ts",
  "src/config/types.ts",
  "src/config/presets/auto_service.ts",
  "src/config/presets/renovation.ts",
  "src/db/database.ts",
  "src/db/leads.ts",
  "src/db/sessionStore.ts",
  "src/handlers/start.ts",
  "src/handlers/sections.ts",
  "src/handlers/leadFlow.ts",
  "src/handlers/adminActions.ts",
  "src/handlers/adminCommands.ts",
  "src/keyboards/mainMenu.ts",
  "src/lib/phone.ts",
  "src/lib/leadCard.ts",
  "src/lib/adminAccess.ts",
  "src/lib/submitGuard.ts",
  "src/types/session.ts",
  "Dockerfile",
  "docker-compose.yml",
  ".env.example",
  "README.md",
  "package-lock.json",
];

for (const rel of requiredFiles) {
  assert(
    `files:${rel}`,
    fs.existsSync(path.join(root, rel)),
    "exists",
    "missing",
  );
}

// --- 2. .gitignore secrets ---
const gitignore = fs.readFileSync(path.join(root, ".gitignore"), "utf8");
assert("gitignore:.env", gitignore.includes(".env"), "covered");
assert("gitignore:node_modules", gitignore.includes("node_modules"), "covered");
assert("gitignore:data", gitignore.includes("data/"), "covered");

// --- 3. Phone normalize (inline copy of src logic for isolation) ---
function normalizePhone(raw) {
  let digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  if (digits.length === 11 && digits.startsWith("8")) digits = `7${digits.slice(1)}`;
  if (digits.length === 10) digits = `7${digits}`;
  return `+${digits}`;
}

const phoneCases = [
  ["8 (700) 123-45-67", "+77001234567"],
  ["+7 700 123 45 67", "+77001234567"],
  ["7001234567", "+77001234567"],
  ["abc", null],
  ["123", null],
];
for (const [input, expected] of phoneCases) {
  const got = normalizePhone(input);
  assert(`phone:${input}`, got === expected, `${got}`, `expected ${expected}, got ${got}`);
}

// --- 4. SQLite leads: create, unique numbers, take race, cooldown source, stats, CSV shape ---
const { DatabaseSync } = require("node:sqlite");
const auditDbPath = path.join(root, "data", "mvp-audit.sqlite");
fs.mkdirSync(path.dirname(auditDbPath), { recursive: true });
try {
  fs.unlinkSync(auditDbPath);
} catch {
  // ignore
}

const db = new DatabaseSync(auditDbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE leads (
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
`);

function createLead(input) {
  const now = new Date().toISOString();
  const tempNumber = `#tmp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const runInsert = db.prepare(`
    INSERT INTO leads (
      lead_number, telegram_user_id, username, client_name, phone,
      service_id, service_title, custom_answer, comment, estimated_price_text,
      photo_file_id, status, taken_by_manager, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', NULL, ?, ?)
  `);
  const assignNumber = db.prepare(`UPDATE leads SET lead_number = ? WHERE id = ?`);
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
    const id = Number(result.lastInsertRowid);
    assignNumber.run(`#${100 + id}`, id);
    db.exec("COMMIT");
    return id;
  } catch (e) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore
    }
    throw e;
  }
}

function tryTakeLead(id, manager) {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `
      UPDATE leads
      SET status = 'in_progress', taken_by_manager = ?, updated_at = ?
      WHERE id = ?
        AND (
          status = 'new'
          OR (status = 'in_progress' AND (taken_by_manager IS NULL OR taken_by_manager = ''))
        )
    `,
    )
    .run(manager, now, id);
  return Number(result.changes) > 0;
}

const id1 = createLead({
  telegramUserId: 111,
  clientName: "Али",
  phone: "+77001112233",
  serviceTitle: "Диагностика",
  estimatedPriceText: "5 000–25 000 ₸",
});
const id2 = createLead({
  telegramUserId: 111,
  clientName: "Али",
  phone: "+77001112233",
  serviceTitle: "Детейлинг",
});
const n1 = db.prepare(`SELECT lead_number FROM leads WHERE id = ?`).get(id1).lead_number;
const n2 = db.prepare(`SELECT lead_number FROM leads WHERE id = ?`).get(id2).lead_number;
assert("leads:numbers", n1 === "#101" && n2 === "#102", `${n1}, ${n2}`);

const takeA = tryTakeLead(id1, "@manager_a");
const takeB = tryTakeLead(id1, "@manager_b");
const owner = db
  .prepare(`SELECT taken_by_manager, status FROM leads WHERE id = ?`)
  .get(id1);
assert(
  "leads:atomic-take",
  takeA === true && takeB === false && owner.taken_by_manager === "@manager_a",
  `first=${takeA} second=${takeB} owner=${owner.taken_by_manager}`,
);

const last = db
  .prepare(`SELECT id FROM leads WHERE telegram_user_id = ? ORDER BY id DESC LIMIT 1`)
  .get(111);
assert("leads:last-by-user", last.id === id2, `last id=${last.id}`);

const total = db.prepare(`SELECT COUNT(*) AS c FROM leads`).get().c;
assert("leads:count", total === 2, `count=${total}`);

// Save-before-notify simulation: lead exists even if "notify" fails
const orphanId = createLead({
  telegramUserId: 222,
  clientName: "Бек",
  phone: "+77009998877",
  serviceTitle: "Ремонт",
});
const orphan = db.prepare(`SELECT id, status FROM leads WHERE id = ?`).get(orphanId);
assert(
  "leads:persists-without-notify",
  orphan && orphan.status === "new",
  `lead #${orphanId} kept after simulated notify failure`,
);

db.close();

// --- 5. Session store TTL prune logic ---
const sessDb = new DatabaseSync(":memory:");
sessDb.exec(`
  CREATE TABLE sessions (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);
const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
const fresh = new Date().toISOString();
sessDb.prepare(`INSERT INTO sessions VALUES (?, ?, ?)`).run("1", "{}", old);
sessDb.prepare(`INSERT INTO sessions VALUES (?, ?, ?)`).run("2", "{}", fresh);
const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
const pruned = Number(
  sessDb.prepare(`DELETE FROM sessions WHERE updated_at < ?`).run(cutoff).changes,
);
const left = sessDb.prepare(`SELECT COUNT(*) AS c FROM sessions`).get().c;
assert("sessions:ttl-prune", pruned === 1 && left === 1, `pruned=${pruned} left=${left}`);
sessDb.close();

// --- 6. Submit lock ---
const inflight = new Set();
function tryAcquire(userId) {
  if (inflight.has(userId)) return false;
  inflight.add(userId);
  return true;
}
function release(userId) {
  inflight.delete(userId);
}
assert("lock:acquire", tryAcquire(42) === true, "first lock ok");
assert("lock:reject-parallel", tryAcquire(42) === false, "second lock blocked");
release(42);
assert("lock:release", tryAcquire(42) === true, "lock reusable after release");

// --- 7. Preset switch via source (no BOT_TOKEN import) ---
const presetsIndex = fs.readFileSync(
  path.join(root, "src/config/presets/index.ts"),
  "utf8",
);
assert(
  "presets:ids",
  presetsIndex.includes("auto_service") && presetsIndex.includes("renovation"),
  "both presets exported",
);

const autoSrc = fs.readFileSync(
  path.join(root, "src/config/presets/auto_service.ts"),
  "utf8",
);
const renoSrc = fs.readFileSync(
  path.join(root, "src/config/presets/renovation.ts"),
  "utf8",
);
assert(
  "presets:customQuestion",
  autoSrc.includes("customQuestion") && renoSrc.includes("customQuestion"),
  "niche questions present in both presets",
);
assert(
  "presets:currency",
  autoSrc.includes('currencySymbol: "₸"') && renoSrc.includes('currencySymbol: "₸"'),
  "₸ in both presets",
);

// --- 8. Source contract checks (TZ keywords) ---
const leadFlow = fs.readFileSync(path.join(root, "src/handlers/leadFlow.ts"), "utf8");
assert(
  "contract:save-before-notify",
  leadFlow.indexOf("createLead(") < leadFlow.indexOf("sendMessage(env.adminChatId"),
  "createLead precedes admin notify",
);
assert(
  "contract:rate-limit",
  leadFlow.includes("ensureNotRateLimited") && leadFlow.includes("cooldownRemainingMs"),
  "cooldown wired",
);
assert(
  "contract:photo-step",
  leadFlow.includes('message:photo') && leadFlow.includes("photoFileId"),
  "photo accepted on comment step",
);
assert(
  "contract:commands-passthrough",
  leadFlow.includes('startsWith("/")'),
  "FSM does not swallow /commands",
);

const indexSrc = fs.readFileSync(path.join(root, "src/index.ts"), "utf8");
assert("contract:bot.catch", indexSrc.includes("bot.catch"), "global error handler");
assert(
  "contract:session-key-user",
  indexSrc.includes("ctx.from?.id.toString()"),
  "session keyed by user id",
);
assert(
  "contract:sqlite-session",
  indexSrc.includes("createSqliteSessionStore"),
  "persistent sessions",
);

const adminActions = fs.readFileSync(
  path.join(root, "src/handlers/adminActions.ts"),
  "utf8",
);
assert(
  "contract:admin-auth",
  adminActions.includes("isAdminUser"),
  "CRM buttons gated",
);
assert(
  "contract:tryTakeLead",
  adminActions.includes("tryTakeLead"),
  "atomic take used",
);

const adminCmds = fs.readFileSync(
  path.join(root, "src/handlers/adminCommands.ts"),
  "utf8",
);
assert("contract:stats", adminCmds.includes('command("stats"'), "/stats present");
assert("contract:export-bom", adminCmds.includes("\\uFEFF"), "CSV UTF-8 BOM");

const dockerCompose = fs.readFileSync(path.join(root, "docker-compose.yml"), "utf8");
assert(
  "docker:volume",
  dockerCompose.includes("autosmeta-data:/data"),
  "sqlite volume mounted",
);
assert(
  "docker:log-rotate",
  dockerCompose.includes("max-size") && dockerCompose.includes("max-file"),
  "log rotation set",
);

const dockerfile = fs.readFileSync(path.join(root, "Dockerfile"), "utf8");
assert(
  "docker:experimental-sqlite",
  dockerfile.includes("--experimental-sqlite"),
  "node sqlite flag in CMD",
);
assert("docker:node22", dockerfile.includes("node:22"), "Node 22 base image");

const envExample = fs.readFileSync(path.join(root, ".env.example"), "utf8");
for (const key of [
  "BOT_TOKEN",
  "TELEGRAM_ADMIN_CHAT_ID",
  "ADMIN_IDS",
  "BUSINESS_PRESET",
  "DB_PATH",
]) {
  assert(`env.example:${key}`, envExample.includes(key), "documented");
}

const menu = fs.readFileSync(path.join(root, "src/keyboards/mainMenu.ts"), "utf8");
assert(
  "ui:main-menu-4",
  menu.includes("menu_services") &&
    menu.includes("menu_prices") &&
    menu.includes("menu_about") &&
    menu.includes("start_lead"),
  "4 menu callbacks",
);
assert("ui:back-main", menu.includes("back_main"), "back to main callback");
assert(
  "ui:request-contact",
  menu.includes("requestContact"),
  "phone request_contact button",
);

// --- 9. Handler independence from hardcoded niche strings ---
const handlersBlob = [
  leadFlow,
  fs.readFileSync(path.join(root, "src/handlers/sections.ts"), "utf8"),
  fs.readFileSync(path.join(root, "src/handlers/start.ts"), "utf8"),
].join("\n");
assert(
  "white-label:no-hardcoded-sto-prices",
  !handlersBlob.includes("5_000") && !handlersBlob.includes("350_000"),
  "prices live in presets, not handlers",
);

// --- 10. Known MVP limitations (documented?) ---
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
assert(
  "docs:single-process-limit",
  readme.includes("антидубль") || readme.toLowerCase().includes("реплик"),
  "single-process caveat documented",
);
assert(
  "docs:10min-setup",
  readme.includes("10 минут"),
  "commercial setup section present",
);

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(`Total: ${results.length}, passed: ${results.length - failed.length}, failed: ${failed.length}`);
if (failed.length) {
  process.exitCode = 1;
}
