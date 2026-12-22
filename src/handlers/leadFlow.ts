import { InlineKeyboard, type Bot } from "grammy";
import { env } from "../config/env.js";
import {
  OTHER_SERVICE_ID,
  OTHER_SERVICE_TITLE,
  business,
  estimatedPriceForService,
  findServiceById,
} from "../config/business.js";
import { createLead, getLastLeadByUser } from "../db/leads.js";
import {
  CALLBACK,
  afterLeadKeyboard,
  leadCommentKeyboard,
  leadCustomKeyboard,
  leadNameKeyboard,
  leadPhoneInlineKeyboard,
  leadPhoneReplyKeyboard,
  leadServicePickKeyboard,
  removeReplyKeyboard,
} from "../keyboards/mainMenu.js";
import { adminLeadKeyboard, buildLeadCardHtml } from "../lib/leadCard.js";
import { escapeHtml } from "../lib/html.js";
import { normalizePhone } from "../lib/phone.js";
import { releaseSubmitLock, tryAcquireSubmitLock } from "../lib/submitGuard.js";
import type { BotContext } from "../types/context.js";
import { createEmptyLeadDraft, resetLeadDraft } from "../types/session.js";
import { showMainMenu } from "./start.js";

const NAME_MIN_LEN = 2;

function cooldownRemainingMs(userId: number): number {
  const last = getLastLeadByUser(userId);
  if (!last) return 0;
  const elapsed = Date.now() - new Date(last.createdAt).getTime();
  const windowMs = env.leadCooldownMinutes * 60_000;
  return Math.max(0, windowMs - elapsed);
}

async function ensureNotRateLimited(ctx: BotContext): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return true;
  const remaining = cooldownRemainingMs(userId);
  if (remaining <= 0) return true;

  const minutes = Math.ceil(remaining / 60_000);
  const text = [
    `⏳ Вы уже оставляли заявку недавно.`,
    `Новую можно отправить через ~${minutes} мин.`,
    "",
    `Срочная связь: ${business.phoneDisplay}`,
    `WhatsApp: https://wa.me/${business.whatsappNumber}`,
  ].join("\n");

  if (ctx.callbackQuery) {
    await ctx.answerCallbackQuery({ text: `Подождите ~${minutes} мин.`, show_alert: true });
  }
  await ctx.reply(text, { reply_markup: afterLeadKeyboard() });
  return false;
}

async function editOrReply(
  ctx: BotContext,
  text: string,
  replyMarkup: InlineKeyboard,
): Promise<void> {
  if (ctx.callbackQuery) {
    await ctx.answerCallbackQuery().catch(() => undefined);
    try {
      await ctx.editMessageText(text, {
        parse_mode: "HTML",
        reply_markup: replyMarkup,
      });
      return;
    } catch {
      // fall through
    }
  }
  await ctx.reply(text, { parse_mode: "HTML", reply_markup: replyMarkup });
}

export async function askLeadService(ctx: BotContext): Promise<void> {
  ctx.session.leadDraft.step = "waiting_service";
  await editOrReply(
    ctx,
    [
      "📋 <b>Шаг: выбор услуги</b>",
      "",
      "Выберите направление или «Другое / Нужна консультация».",
    ].join("\n"),
    leadServicePickKeyboard(),
  );
}

async function askCustomOrNext(ctx: BotContext): Promise<void> {
  const draft = ctx.session.leadDraft;
  const service =
    draft.serviceId && draft.serviceId !== OTHER_SERVICE_ID
      ? findServiceById(draft.serviceId)
      : undefined;

  if (service?.customQuestion) {
    draft.step = "waiting_custom";
    await editOrReply(
      ctx,
      ["🔎 <b>Уточнение по услуге</b>", "", escapeHtml(service.customQuestion)].join(
        "\n",
      ),
      leadCustomKeyboard(true),
    );
    return;
  }

  await askLeadName(ctx);
}

export async function askLeadName(ctx: BotContext): Promise<void> {
  ctx.session.leadDraft.step = "waiting_name";
  await editOrReply(
    ctx,
    ["📝 <b>Имя</b>", "", "Напишите, как к вам обращаться."].join("\n"),
    leadNameKeyboard(),
  );
}

async function askLeadPhone(ctx: BotContext): Promise<void> {
  ctx.session.leadDraft.step = "waiting_phone";
  await ctx.reply(
    [
      "📱 <b>Телефон</b>",
      "",
      "Отправьте номер кнопкой ниже или введите текстом.",
      "Номер будет приведён к формату +7…",
    ].join("\n"),
    {
      parse_mode: "HTML",
      reply_markup: leadPhoneReplyKeyboard(),
    },
  );
  await ctx.reply("Также можно вернуться в меню:", {
    reply_markup: leadPhoneInlineKeyboard(),
  });
}

async function askLeadComment(ctx: BotContext): Promise<void> {
  ctx.session.leadDraft.step = "waiting_comment";
  await ctx.reply(
    [
      "💬 <b>Комментарий или фото</b>",
      "",
      "Кратко опишите задачу или пришлите 1 фото объекта/проблемы.",
      "Можно нажать «Пропустить».",
    ].join("\n"),
    {
      parse_mode: "HTML",
      reply_markup: removeReplyKeyboard(),
    },
  );
  await ctx.reply("Комментарий / фото:", {
    reply_markup: leadCommentKeyboard(),
  });
}

function applyServiceSelection(ctx: BotContext, serviceId: string): boolean {
  if (serviceId === OTHER_SERVICE_ID) {
    ctx.session.leadDraft.serviceId = OTHER_SERVICE_ID;
    ctx.session.leadDraft.serviceTitle = OTHER_SERVICE_TITLE;
    return true;
  }
  const service = findServiceById(serviceId);
  if (!service) return false;
  ctx.session.leadDraft.serviceId = service.id;
  ctx.session.leadDraft.serviceTitle = service.title;
  return true;
}

async function beginLeadFlow(ctx: BotContext, serviceId?: string): Promise<void> {
  if (!(await ensureNotRateLimited(ctx))) {
    return;
  }

  ctx.session.leadDraft = createEmptyLeadDraft();

  if (serviceId) {
    if (!applyServiceSelection(ctx, serviceId)) {
      if (ctx.callbackQuery) {
        await ctx.answerCallbackQuery({ text: "Услуга не найдена" });
      }
      return;
    }
    await askCustomOrNext(ctx);
    return;
  }

  await askLeadService(ctx);
}

async function submitLead(ctx: BotContext, comment?: string): Promise<void> {
  const draft = ctx.session.leadDraft;
  if (comment !== undefined) {
    draft.comment = comment;
  }

  const userId = ctx.from?.id;
  if (!userId) {
    await ctx.reply("Не удалось определить пользователя. Нажмите /start.");
    return;
  }

  const name = draft.name?.trim();
  const phone = draft.phone?.trim();
  if (!name || name.length < NAME_MIN_LEN || !phone) {
    await ctx.reply(
      "Заявка неполная. Начните оформление заново через «Оставить заявку».",
      { reply_markup: afterLeadKeyboard() },
    );
    ctx.session.leadDraft = resetLeadDraft();
    return;
  }

  if (!(await ensureNotRateLimited(ctx))) {
    ctx.session.leadDraft = resetLeadDraft();
    return;
  }

  if (!tryAcquireSubmitLock(userId)) {
    await ctx.reply("Заявка уже отправляется, подождите секунду…");
    return;
  }

  try {
    const service =
      draft.serviceId && draft.serviceId !== OTHER_SERVICE_ID
        ? findServiceById(draft.serviceId)
        : undefined;

    const lead = createLead({
      telegramUserId: userId,
      username: ctx.from?.username,
      clientName: name,
      phone,
      serviceId: draft.serviceId,
      serviceTitle: draft.serviceTitle || OTHER_SERVICE_TITLE,
      customAnswer: draft.customAnswer,
      comment: draft.comment?.trim() || undefined,
      estimatedPriceText: estimatedPriceForService(service),
      photoFileId: draft.photoFileId,
    });

    const card = buildLeadCardHtml(lead);
    const keyboard = adminLeadKeyboard(lead.id);

    try {
      if (lead.photoFileId) {
        await ctx.api.sendPhoto(env.adminChatId, lead.photoFileId, {
          caption: `${lead.leadNumber} · фото от клиента`,
        });
      }
      await ctx.api.sendMessage(env.adminChatId, card, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
    } catch (error) {
      console.error("[lead] Не удалось отправить карточку менеджеру:", error);
      await ctx.reply(
        [
          "Заявка сохранена в базе, но не удалось уведомить менеджеров в чат.",
          `Свяжитесь напрямую: ${business.phoneDisplay}`,
        ].join("\n"),
        { reply_markup: afterLeadKeyboard() },
      );
      ctx.session.leadDraft = resetLeadDraft();
      return;
    }

    const clientSummary = [
      `✅ <b>Заявка ${escapeHtml(lead.leadNumber)} принята!</b>`,
      "",
      "Менеджер свяжется с вами в ближайшее время.",
      "",
      `<b>Услуга:</b> ${escapeHtml(lead.serviceTitle)}`,
      `<b>Ориентир:</b> ${escapeHtml(lead.estimatedPriceText || "по запросу")}`,
      `<b>Имя:</b> ${escapeHtml(lead.clientName)}`,
      `<b>Телефон:</b> ${escapeHtml(lead.phone)}`,
    ].join("\n");

    ctx.session.leadDraft = resetLeadDraft();

    await ctx.reply(clientSummary, {
      parse_mode: "HTML",
      reply_markup: afterLeadKeyboard(),
    });
  } finally {
    releaseSubmitLock(userId);
  }
}

function isBackToMainText(text: string | undefined): boolean {
  return text?.trim() === "⬅️ В главное меню";
}

export function registerLeadHandlers(bot: Bot<BotContext>): void {
  bot.callbackQuery(CALLBACK.startLead, async (ctx) => {
    await beginLeadFlow(ctx);
  });

  bot.callbackQuery(new RegExp(`^${CALLBACK.orderPrefix}(.+)$`), async (ctx) => {
    const serviceId = ctx.match?.[1];
    if (!serviceId) {
      await ctx.answerCallbackQuery({ text: "Услуга не найдена" });
      return;
    }
    await beginLeadFlow(ctx, serviceId);
  });

  bot.callbackQuery(new RegExp(`^${CALLBACK.pickServicePrefix}(.+)$`), async (ctx) => {
    if (ctx.session.leadDraft.step !== "waiting_service") {
      await ctx.answerCallbackQuery({ text: "Сейчас этот шаг недоступен" });
      return;
    }
    const serviceId = ctx.match?.[1];
    if (!serviceId || !applyServiceSelection(ctx, serviceId)) {
      await ctx.answerCallbackQuery({ text: "Услуга не найдена" });
      return;
    }
    await askCustomOrNext(ctx);
  });

  bot.callbackQuery(CALLBACK.leadSkipCustom, async (ctx) => {
    if (ctx.session.leadDraft.step !== "waiting_custom") {
      await ctx.answerCallbackQuery({ text: "Сейчас этот шаг недоступен" });
      return;
    }
    await ctx.answerCallbackQuery().catch(() => undefined);
    await askLeadName(ctx);
  });

  bot.callbackQuery(CALLBACK.leadSkipComment, async (ctx) => {
    if (ctx.session.leadDraft.step !== "waiting_comment") {
      await ctx.answerCallbackQuery({ text: "Сейчас этот шаг недоступен" });
      return;
    }
    await ctx.answerCallbackQuery().catch(() => undefined);
    await submitLead(ctx, undefined);
  });

  bot.callbackQuery(CALLBACK.backMain, async (ctx) => {
    await showMainMenu(ctx);
  });

  bot.on("message:contact", async (ctx, next) => {
    if (ctx.session.leadDraft.step !== "waiting_phone") {
      return next();
    }

    const phone = normalizePhone(ctx.message.contact.phone_number);
    if (!phone) {
      await ctx.reply(
        "Не удалось распознать номер. Отправьте контакт ещё раз или введите номер текстом.",
        { reply_markup: leadPhoneReplyKeyboard() },
      );
      return;
    }

    ctx.session.leadDraft.phone = phone;
    if (!ctx.session.leadDraft.name && ctx.message.contact.first_name?.trim()) {
      ctx.session.leadDraft.name = ctx.message.contact.first_name.trim();
    }
    await askLeadComment(ctx);
  });

  bot.on("message:photo", async (ctx, next) => {
    if (ctx.session.leadDraft.step !== "waiting_comment") {
      return next();
    }
    const photos = ctx.message.photo;
    const best = photos[photos.length - 1];
    ctx.session.leadDraft.photoFileId = best.file_id;
    ctx.session.leadDraft.comment = ctx.message.caption?.trim() || "Фото приложено";
    await submitLead(ctx);
  });

  bot.on("message:text", async (ctx, next) => {
    const text = ctx.message.text;
    const step = ctx.session.leadDraft.step;

    // Не перехватывать команды (/stats, /export, /start…) во время FSM
    if (text.trim().startsWith("/")) {
      return next();
    }

    if (isBackToMainText(text)) {
      await showMainMenu(ctx);
      return;
    }

    if (step === "idle" || step === "waiting_service") {
      return next();
    }

    if (step === "waiting_custom") {
      const answer = text.trim();
      if (answer.length < 1) {
        await ctx.reply("Напишите ответ или нажмите «Пропустить».", {
          reply_markup: leadCustomKeyboard(true),
        });
        return;
      }
      ctx.session.leadDraft.customAnswer = answer;
      await askLeadName(ctx);
      return;
    }

    if (step === "waiting_name") {
      const name = text.trim();
      if (name.length < NAME_MIN_LEN) {
        await ctx.reply(
          `Имя слишком короткое. Напишите минимум ${NAME_MIN_LEN} символа.`,
          { reply_markup: leadNameKeyboard() },
        );
        return;
      }
      ctx.session.leadDraft.name = name;
      await askLeadPhone(ctx);
      return;
    }

    if (step === "waiting_phone") {
      const phone = normalizePhone(text);
      if (!phone) {
        await ctx.reply(
          "Номер не похож на телефон. Введите номер или нажмите «📱 Отправить номер телефона».",
          { reply_markup: leadPhoneReplyKeyboard() },
        );
        return;
      }
      ctx.session.leadDraft.phone = phone;
      await askLeadComment(ctx);
      return;
    }

    if (step === "waiting_comment") {
      const comment = text.trim();
      if (!comment) {
        await ctx.reply(
          "Напишите комментарий, пришлите фото или нажмите «Пропустить».",
          { reply_markup: leadCommentKeyboard() },
        );
        return;
      }
      await submitLead(ctx, comment);
      return;
    }

    return next();
  });
}
