import { env } from "../config/env.js";
import type { BotContext } from "../types/context.js";

export function isAdminUser(ctx: BotContext): boolean {
  const userId = ctx.from?.id;
  if (userId && env.adminIds.includes(userId)) {
    return true;
  }
  // Любой участник рабочего чата менеджеров может жать CRM-кнопки и команды
  if (ctx.chat?.id === env.adminChatId) {
    return true;
  }
  return false;
}

export function managerLabel(ctx: BotContext): string {
  const from = ctx.from;
  if (!from) return "менеджер";
  if (from.username) return `@${from.username}`;
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ").trim();
  return name || `id:${from.id}`;
}
