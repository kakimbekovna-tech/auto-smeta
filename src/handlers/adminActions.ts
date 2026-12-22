import type { Bot } from "grammy";
import { getLeadById, tryTakeLead, updateLeadStatus, type LeadStatus } from "../db/leads.js";
import { isAdminUser, managerLabel } from "../lib/adminAccess.js";
import { adminLeadKeyboard, buildLeadCardHtml } from "../lib/leadCard.js";
import type { BotContext } from "../types/context.js";

const ADMIN_ACTION_RE = /^admin:(take|done|reject):(\d+)$/;

async function refreshAdminCard(ctx: BotContext, leadId: number): Promise<void> {
  const lead = getLeadById(leadId);
  if (!lead) {
    await ctx.answerCallbackQuery({ text: "Заявка не найдена", show_alert: true });
    return;
  }

  const html = buildLeadCardHtml(lead);
  const keyboard = adminLeadKeyboard(lead.id);

  try {
    if (ctx.callbackQuery?.message && "photo" in ctx.callbackQuery.message) {
      await ctx.editMessageCaption({
        caption: html,
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
    } else {
      await ctx.editMessageText(html, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
    }
  } catch (error) {
    console.error("[admin] Не удалось обновить карточку:", error);
  }
}

export function registerAdminActions(bot: Bot<BotContext>): void {
  bot.callbackQuery(ADMIN_ACTION_RE, async (ctx) => {
    if (!isAdminUser(ctx)) {
      await ctx.answerCallbackQuery({
        text: "Недостаточно прав для смены статуса",
        show_alert: true,
      });
      return;
    }

    const action = ctx.match?.[1] as "take" | "done" | "reject" | undefined;
    const leadId = Number(ctx.match?.[2]);
    if (!action || !Number.isInteger(leadId)) {
      await ctx.answerCallbackQuery({ text: "Некорректная кнопка" });
      return;
    }

    const current = getLeadById(leadId);
    if (!current) {
      await ctx.answerCallbackQuery({ text: "Заявка не найдена", show_alert: true });
      return;
    }

    const manager = managerLabel(ctx);

    if (action === "take") {
      if (current.status === "done" || current.status === "rejected") {
        await ctx.answerCallbackQuery({
          text: "Заявка уже закрыта",
          show_alert: true,
        });
        return;
      }

      const taken = tryTakeLead(leadId, manager);
      if (!taken) {
        const latest = getLeadById(leadId);
        await ctx.answerCallbackQuery({
          text: latest?.takenByManager
            ? `Уже в работе у ${latest.takenByManager}`
            : "Не удалось взять заявку",
          show_alert: true,
        });
        await refreshAdminCard(ctx, leadId);
        return;
      }

      await ctx.answerCallbackQuery({ text: "Вы взяли заявку в работу" });
      await refreshAdminCard(ctx, leadId);
      return;
    }

    if (current.status === "done" || current.status === "rejected") {
      await ctx.answerCallbackQuery({
        text: "Статус уже финальный",
        show_alert: true,
      });
      return;
    }

    const status: LeadStatus = action === "done" ? "done" : "rejected";
    updateLeadStatus(leadId, status, manager);
    await ctx.answerCallbackQuery({
      text: status === "done" ? "Заявка завершена" : "Отмечен отказ",
    });
    await refreshAdminCard(ctx, leadId);
  });
}
