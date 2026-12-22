import type { Bot } from "grammy";
import { business } from "../config/business.js";
import { mainMenuKeyboard, removeReplyKeyboard } from "../keyboards/mainMenu.js";
import { resetLeadDraft, type SessionData } from "../types/session.js";
import type { BotContext } from "../types/context.js";

export function welcomeText(): string {
  return [
    `👋 Добро пожаловать в <b>${business.brandName}</b>!`,
    "",
    business.welcomeText,
    "",
    `${business.city} · ${business.workingHours}`,
    "",
    "Выберите раздел в меню ниже:",
  ].join("\n");
}

export async function showMainMenu(ctx: BotContext): Promise<void> {
  ctx.session.leadDraft = resetLeadDraft();

  const text = welcomeText();
  const keyboard = mainMenuKeyboard();

  if (ctx.callbackQuery) {
    await ctx.answerCallbackQuery().catch(() => undefined);
    try {
      await ctx.editMessageText(text, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
      return;
    } catch {
      // сообщение могло быть с reply-клавиатурой / нередактируемым
    }
  }

  await ctx.reply(text, {
    parse_mode: "HTML",
    reply_markup: removeReplyKeyboard(),
  });
  await ctx.reply("Главное меню:", { reply_markup: keyboard });
}

export function registerStartHandlers(bot: Bot<BotContext>): void {
  bot.command("start", async (ctx) => {
    await showMainMenu(ctx);
  });
}

export function initialSession(): SessionData {
  return { leadDraft: resetLeadDraft() };
}
