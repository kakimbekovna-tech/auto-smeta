import { InlineKeyboard, Keyboard } from "grammy";
import { business, OTHER_SERVICE_ID } from "../config/business.js";

export const CALLBACK = {
  menuServices: "menu_services",
  menuPrices: "menu_prices",
  menuAbout: "menu_about",
  startLead: "start_lead",
  backMain: "back_main",
  leadSkipComment: "lead_skip_comment",
  leadSkipCustom: "lead_skip_custom",
  servicePrefix: "service_",
  orderPrefix: "order_",
  pickServicePrefix: "pick_",
} as const;

export function mainMenuKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("Каталог/Услуги", CALLBACK.menuServices)
    .row()
    .text("Цены", CALLBACK.menuPrices)
    .row()
    .text("О компании", CALLBACK.menuAbout)
    .row()
    .text("Оставить заявку", CALLBACK.startLead);
}

export function backToMainKeyboard(): InlineKeyboard {
  return new InlineKeyboard().text("⬅️ В главное меню", CALLBACK.backMain);
}

export function servicesKeyboard(): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const service of business.services) {
    kb.text(service.title, `${CALLBACK.servicePrefix}${service.id}`).row();
  }
  kb.text("Оставить заявку", CALLBACK.startLead).row();
  kb.text("⬅️ В главное меню", CALLBACK.backMain);
  return kb;
}

export function serviceCardKeyboard(serviceId: string): InlineKeyboard {
  return new InlineKeyboard()
    .text("Рассчитать эту услугу", `${CALLBACK.orderPrefix}${serviceId}`)
    .row()
    .text("⬅️ В главное меню", CALLBACK.backMain);
}

export function leadServicePickKeyboard(): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const service of business.services) {
    kb.text(service.title, `${CALLBACK.pickServicePrefix}${service.id}`).row();
  }
  kb.text("Другое / Нужна консультация", `${CALLBACK.pickServicePrefix}${OTHER_SERVICE_ID}`)
    .row()
    .text("⬅️ В главное меню", CALLBACK.backMain);
  return kb;
}

export function pricesKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("Оставить заявку", CALLBACK.startLead)
    .row()
    .text("⬅️ В главное меню", CALLBACK.backMain);
}

export function aboutKeyboard(): InlineKeyboard {
  return backToMainKeyboard();
}

export function leadNameKeyboard(): InlineKeyboard {
  return backToMainKeyboard();
}

export function leadCustomKeyboard(canSkip: boolean): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (canSkip) {
    kb.text("Пропустить", CALLBACK.leadSkipCustom).row();
  }
  kb.text("⬅️ В главное меню", CALLBACK.backMain);
  return kb;
}

export function leadPhoneInlineKeyboard(): InlineKeyboard {
  return backToMainKeyboard();
}

export function leadPhoneReplyKeyboard(): Keyboard {
  return new Keyboard()
    .requestContact("📱 Отправить номер телефона")
    .row()
    .text("⬅️ В главное меню")
    .resized()
    .oneTime();
}

export function leadCommentKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("Пропустить", CALLBACK.leadSkipComment)
    .row()
    .text("⬅️ В главное меню", CALLBACK.backMain);
}

export function afterLeadKeyboard(): InlineKeyboard {
  return backToMainKeyboard();
}

export function removeReplyKeyboard() {
  return { remove_keyboard: true as const };
}
