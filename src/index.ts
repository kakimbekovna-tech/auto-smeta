import { Bot, session } from "grammy";
import { business } from "./config/business.js";
import { env } from "./config/env.js";
import { initDatabase } from "./db/database.js";
import { createSqliteSessionStore, pruneExpiredSessions } from "./db/sessionStore.js";
import { registerAdminActions } from "./handlers/adminActions.js";
import { registerAdminCommands } from "./handlers/adminCommands.js";
import { registerLeadHandlers } from "./handlers/leadFlow.js";
import { registerSectionHandlers } from "./handlers/sections.js";
import { initialSession, registerStartHandlers } from "./handlers/start.js";
import type { BotContext } from "./types/context.js";

function log(level: "info" | "error", message: string, detail?: unknown): void {
  if (env.logLevel === "error" && level === "info") {
    return;
  }
  const line = `[auto-smeta] ${message}`;
  if (level === "error") {
    console.error(line, detail ?? "");
  } else {
    console.log(line, detail ?? "");
  }
}

initDatabase(env.dbPath);
const pruned = pruneExpiredSessions();
if (pruned > 0) {
  log("info", `Очищено просроченных сессий: ${pruned}`);
}

const bot = new Bot<BotContext>(env.botToken);

bot.use(
  session({
    initial: initialSession,
    storage: createSqliteSessionStore(),
    // Сессия на пользователя, а не на чат — иначе в админ-группе черновики пересекаются
    getSessionKey: (ctx) => ctx.from?.id.toString(),
  }),
);

// Админ-команды раньше FSM-текста, чтобы /stats и /export не перехватывались сценарием заявки
registerStartHandlers(bot);
registerAdminCommands(bot);
registerSectionHandlers(bot);
registerLeadHandlers(bot);
registerAdminActions(bot);

bot.catch(async (err) => {
  const ctx = err.ctx;
  log("error", `Ошибка при обновлении ${ctx.update.update_id}`, err.error);

  try {
    await ctx.reply(
      "Произошла ошибка при обработке запроса. Попробуйте ещё раз или нажмите /start.",
    );
  } catch (replyError) {
    log("error", "Не удалось отправить сообщение об ошибке пользователю", replyError);
  }
});

async function main(): Promise<void> {
  await bot.api.setMyCommands([
    { command: "start", description: `Главное меню ${business.brandName}` },
    { command: "stats", description: "Статистика заявок (админ)" },
    { command: "export", description: "Выгрузка заявок CSV (админ)" },
  ]);

  log(
    "info",
    `Бот запускается · preset=${env.businessPreset} · brand=${business.brandName} · db=${env.dbPath}`,
  );

  await bot.start({
    onStart: (info) => {
      log("info", `Бот @${info.username} запущен`);
    },
  });
}

main().catch((error) => {
  console.error("[auto-smeta] Критическая ошибка запуска:", error);
  process.exit(1);
});
