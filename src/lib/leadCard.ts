import { InlineKeyboard } from "grammy";
import { business } from "../config/business.js";
import type { LeadRow, LeadStatus } from "../db/leads.js";
import { escapeHtml, formatDateTime } from "./html.js";
import { phoneDigitsForWhatsApp } from "./phone.js";

const STATUS_LABEL: Record<LeadStatus, string> = {
  new: "🆕 Новая",
  in_progress: "🟡 В работе",
  done: "✅ Завершена",
  rejected: "❌ Отказ",
};

export function buildLeadCardHtml(lead: LeadRow): string {
  const username = lead.username ? `@${lead.username}` : "нет username";
  const userLink = `<a href="tg://user?id=${lead.telegramUserId}">профиль</a> (ID: ${lead.telegramUserId})`;
  const waDigits = phoneDigitsForWhatsApp(lead.phone);
  const waLink = waDigits
    ? `<a href="https://wa.me/${waDigits}">WhatsApp</a>`
    : "—";

  const lines = [
    `🛠 <b>Заявка ${escapeHtml(lead.leadNumber)} — ${escapeHtml(business.brandName)}</b>`,
    `<b>Статус:</b> ${STATUS_LABEL[lead.status]}`,
    lead.takenByManager
      ? `<b>Ответственный:</b> ${escapeHtml(lead.takenByManager)}`
      : "<b>Ответственный:</b> не назначен",
    "",
    `<b>Услуга:</b> ${escapeHtml(lead.serviceTitle)}`,
    `<b>Ориентир цены:</b> ${escapeHtml(lead.estimatedPriceText || "по запросу")}`,
    lead.customAnswer
      ? `<b>Уточнение:</b> ${escapeHtml(lead.customAnswer)}`
      : null,
    `<b>Имя:</b> ${escapeHtml(lead.clientName)}`,
    `<b>Телефон:</b> ${escapeHtml(lead.phone)}`,
    `<b>Комментарий:</b> ${escapeHtml(lead.comment || "Без комментария")}`,
    `<b>Клиент:</b> ${escapeHtml(username)} · ${userLink}`,
    `<b>WhatsApp:</b> ${waLink}`,
    `<b>Создана:</b> ${escapeHtml(formatDateTime(lead.createdAt))}`,
  ];

  return lines.filter((line) => line !== null).join("\n");
}

export function adminLeadKeyboard(leadId: number): InlineKeyboard {
  return new InlineKeyboard()
    .text("🟡 Взять в работу", `admin:take:${leadId}`)
    .row()
    .text("✅ Завершена", `admin:done:${leadId}`)
    .text("❌ Отказ", `admin:reject:${leadId}`);
}
