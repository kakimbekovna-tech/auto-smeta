import { type Bot, type InlineKeyboard } from "grammy";
import {
  business,
  findServiceById,
  formatPriceRange,
} from "../config/business.js";
import {
  aboutKeyboard,
  CALLBACK,
  pricesKeyboard,
  serviceCardKeyboard,
  servicesKeyboard,
} from "../keyboards/mainMenu.js";
import type { BotContext } from "../types/context.js";
import { createEmptyLeadDraft } from "../types/session.js";

function servicesText(): string {
  const lines = [
    `<b>Каталог / Услуги — ${business.brandName}</b>`,
    "",
    "Нажмите услугу, чтобы посмотреть детали и рассчитать смету.",
    "",
  ];

  for (const service of business.services) {
    lines.push(
      `• <b>${service.title}</b> (${service.category}) — ${service.description}`,
      `  Ориентир: ${formatPriceRange(service.priceFrom, service.priceTo, service.unit)}`,
      "",
    );
  }

  return lines.join("\n").trimEnd();
}

function pricesText(): string {
  const lines = [
    `<b>Цены — ${business.brandName}</b>`,
    "",
    `Валюта: ${business.currencySymbol}`,
    "",
  ];

  for (const service of business.services) {
    lines.push(
      `• <b>${service.title}</b>: ${formatPriceRange(service.priceFrom, service.priceTo, service.unit)}`,
    );
  }

  lines.push("", business.priceDisclaimer);
  return lines.join("\n");
}

function aboutText(): string {
  return [
    `<b>О компании — ${business.brandName}</b>`,
    "",
    business.aboutText,
    "",
    `<b>Адрес:</b> ${business.address}`,
    `<b>Телефон:</b> ${business.phoneDisplay}`,
  ].join("\n");
}

async function editOrReply(
  ctx: BotContext,
  text: string,
  reply_markup: InlineKeyboard,
): Promise<void> {
  if (ctx.callbackQuery) {
    await ctx.answerCallbackQuery().catch(() => undefined);
    try {
      await ctx.editMessageText(text, {
        parse_mode: "HTML",
        reply_markup,
      });
      return;
    } catch {
      // fall through
    }
  }

  await ctx.reply(text, { parse_mode: "HTML", reply_markup });
}

export function registerSectionHandlers(bot: Bot<BotContext>): void {
  bot.callbackQuery(CALLBACK.menuServices, async (ctx) => {
    ctx.session.leadDraft = createEmptyLeadDraft();
    await editOrReply(ctx, servicesText(), servicesKeyboard());
  });

  bot.callbackQuery(CALLBACK.menuPrices, async (ctx) => {
    ctx.session.leadDraft = createEmptyLeadDraft();
    await editOrReply(ctx, pricesText(), pricesKeyboard());
  });

  bot.callbackQuery(CALLBACK.menuAbout, async (ctx) => {
    ctx.session.leadDraft = createEmptyLeadDraft();
    await editOrReply(ctx, aboutText(), aboutKeyboard());
  });

  bot.callbackQuery(new RegExp(`^${CALLBACK.servicePrefix}(.+)$`), async (ctx) => {
    const serviceId = ctx.match?.[1];
    if (!serviceId) {
      await ctx.answerCallbackQuery({ text: "Услуга не найдена" });
      return;
    }

    const service = findServiceById(serviceId);
    if (!service) {
      await ctx.answerCallbackQuery({ text: "Услуга не найдена" });
      return;
    }

    await ctx.answerCallbackQuery().catch(() => undefined);

    const text = [
      `<b>${service.title}</b>`,
      `<i>${service.category}</i>`,
      "",
      service.description,
      `Ориентир: ${formatPriceRange(service.priceFrom, service.priceTo, service.unit)}`,
      "",
      business.priceDisclaimer,
    ].join("\n");

    try {
      await ctx.editMessageText(text, {
        parse_mode: "HTML",
        reply_markup: serviceCardKeyboard(service.id),
      });
    } catch {
      await ctx.reply(text, {
        parse_mode: "HTML",
        reply_markup: serviceCardKeyboard(service.id),
      });
    }
  });
}
