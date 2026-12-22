import { InputFile, type Bot } from "grammy";
import { business } from "../config/business.js";
import { getLeadStats, listAllLeads, type LeadRow } from "../db/leads.js";
import { isAdminUser } from "../lib/adminAccess.js";
import type { BotContext } from "../types/context.js";

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

function leadsToCsv(leads: LeadRow[]): string {
  const header = [
    "leadNumber",
    "status",
    "createdAt",
    "updatedAt",
    "clientName",
    "phone",
    "serviceTitle",
    "customAnswer",
    "comment",
    "estimatedPriceText",
    "telegramUserId",
    "username",
    "takenByManager",
  ];

  const lines = [header.join(",")];
  for (const lead of leads) {
    lines.push(
      [
        lead.leadNumber,
        lead.status,
        lead.createdAt,
        lead.updatedAt,
        lead.clientName,
        lead.phone,
        lead.serviceTitle,
        lead.customAnswer ?? "",
        lead.comment ?? "",
        lead.estimatedPriceText ?? "",
        String(lead.telegramUserId),
        lead.username ?? "",
        lead.takenByManager ?? "",
      ]
        .map(csvEscape)
        .join(","),
    );
  }

  // UTF-8 BOM для корректного открытия в Excel
  return `\uFEFF${lines.join("\r\n")}`;
}

export function registerAdminCommands(bot: Bot<BotContext>): void {
  bot.command("stats", async (ctx) => {
    if (!isAdminUser(ctx)) {
      await ctx.reply("Команда доступна только администраторам.");
      return;
    }

    const stats = getLeadStats();
    const top =
      stats.topServices.length === 0
        ? "пока нет данных"
        : stats.topServices
            .map((item, index) => `${index + 1}. ${item.title} — ${item.count}`)
            .join("\n");

    await ctx.reply(
      [
        `📊 <b>Статистика — ${business.brandName}</b>`,
        "",
        `<b>Всего заявок:</b> ${stats.total}`,
        `<b>Сегодня:</b> ${stats.today}`,
        `<b>За 7 дней:</b> ${stats.last7Days}`,
        "",
        "<b>По статусам:</b>",
        `• Новые: ${stats.byStatus.new}`,
        `• В работе: ${stats.byStatus.in_progress}`,
        `• Завершены: ${stats.byStatus.done}`,
        `• Отказ: ${stats.byStatus.rejected}`,
        "",
        "<b>Топ-3 услуг:</b>",
        top,
      ].join("\n"),
      { parse_mode: "HTML" },
    );
  });

  bot.command("export", async (ctx) => {
    if (!isAdminUser(ctx)) {
      await ctx.reply("Команда доступна только администраторам.");
      return;
    }

    const leads = listAllLeads();
    if (leads.length === 0) {
      await ctx.reply("Пока нет заявок для выгрузки.");
      return;
    }

    const csv = leadsToCsv(leads);
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `leads-${business.presetId}-${stamp}.csv`;

    await ctx.replyWithDocument(new InputFile(Buffer.from(csv, "utf8"), filename), {
      caption: `Выгрузка ${leads.length} заявок (${business.brandName})`,
    });
  });
}
