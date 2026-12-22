import "./styles.css";
import {
  brandParts,
  business,
  formatPriceRange,
  telegramBotUrl,
} from "./data/business";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) {
  throw new Error("#app not found");
}

document.title = `${business.brandName} — быстрый расчёт и заявка`;

const parts = brandParts(business.brandName);
const brandHtml = parts.accent
  ? `${parts.left}<span>${parts.accent}</span>${parts.right}`
  : business.brandName;

const heroTitle =
  business.presetId === "renovation"
    ? "Смета на ремонт без ожидания на линии"
    : "Смета и запись без ожидания на линии";

const bullets =
  business.presetId === "renovation"
    ? [
        "Ориентировочная вилка до замера",
        "Ремонт, отделка и мебель на заказ",
        "Приём заявок круглосуточно",
      ]
    : [
        "Ориентировочная вилка до осмотра",
        "СТО, детейлинг и работы на заказ",
        "Приём заявок круглосуточно",
      ];

const serviceOptions = business.services
  .map(
    (s) =>
      `<option value="${s.id}">${s.title} · ${formatPriceRange(s.priceFrom, s.priceTo, s.unit)}</option>`,
  )
  .join("");

const serviceRows = business.services
  .map(
    (s) => `
      <article class="service-row">
        <h3>${s.title}</h3>
        <p>${s.description}</p>
        <div class="price">${formatPriceRange(s.priceFrom, s.priceTo, s.unit)}</div>
      </article>
    `,
  )
  .join("");

app.innerHTML = `
  <header class="hero">
    <div class="hero-bg" data-preset="${business.presetId}" aria-hidden="true"></div>
    <div class="shell">
      <p class="brand">${brandHtml}</p>
      <h1>${heroTitle}</h1>
      <p>${business.welcomeText} ${business.city}.</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="#lead">Оставить заявку</a>
        <a class="btn btn-ghost" href="#services">Смотреть услуги</a>
        <a class="btn btn-ghost" href="${telegramBotUrl}" target="_blank" rel="noopener noreferrer">Написать в мессенджер</a>
      </div>
    </div>
  </header>

  <section id="services">
    <div class="shell">
      <div class="section-head">
        <h2>Каталог и ориентиры цен</h2>
        <p>${business.priceDisclaimer}</p>
      </div>
      <div class="services">${serviceRows}</div>
      <p class="note">${business.workingHours}</p>
    </div>
  </section>

  <section class="lead" id="lead">
    <div class="shell lead-grid">
      <div class="lead-copy">
        <div class="section-head">
          <h2>Заявка за 1–2 минуты</h2>
          <p>Тот же сценарий, что в Telegram-боте: услуга, уточнение, имя, телефон, комментарий. Менеджер свяжется и зафиксирует точную смету.</p>
        </div>
        <ul>
          ${bullets.map((item) => `<li>${item}</li>`).join("")}
        </ul>
      </div>

      <form class="form" id="lead-form" novalidate>
        <div class="fields">
          <label>
            Услуга / направление
            <select name="service" required>
              <option value="">Выберите услугу</option>
              ${serviceOptions}
              <option value="other">Другое / не уверен</option>
            </select>
          </label>
          <label>
            Имя
            <input name="name" type="text" autocomplete="name" placeholder="Как к вам обращаться" required minlength="2" />
          </label>
          <label>
            Телефон
            <input name="phone" type="tel" autocomplete="tel" placeholder="+7 7XX XXX XX XX" required />
          </label>
          <label>
            Комментарий
            <textarea name="comment" placeholder="Детали задачи, удобное время связи"></textarea>
          </label>
          <p class="error" id="form-error" role="alert"></p>
        </div>
        <div class="success" id="form-success" role="status"></div>
        <div class="submit-row">
          <button class="btn btn-primary" type="submit">Отправить заявку</button>
          <span class="meta">Демо на сайте · живые заявки принимает бот</span>
        </div>
      </form>
    </div>
  </section>

  <footer>
    <div class="shell">
      <strong>${business.brandName}</strong>
      · ${business.city}
      · ${business.address}
      · пресет <code>${business.presetId}</code>
    </div>
  </footer>
`;

function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  if (digits.length === 11 && digits.startsWith("8")) {
    digits = `7${digits.slice(1)}`;
  }
  if (digits.length === 10) {
    digits = `7${digits}`;
  }
  return `+${digits}`;
}

const form = document.querySelector<HTMLFormElement>("#lead-form");
const errorEl = document.querySelector<HTMLParagraphElement>("#form-error");
const successEl = document.querySelector<HTMLDivElement>("#form-success");

form?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!form || !errorEl || !successEl) return;

  const data = new FormData(form);
  const name = String(data.get("name") ?? "").trim();
  const phoneRaw = String(data.get("phone") ?? "").trim();
  const serviceId = String(data.get("service") ?? "");
  const comment = String(data.get("comment") ?? "").trim() || "Без комментария";

  errorEl.textContent = "";

  if (name.length < 2) {
    errorEl.textContent = "Укажите имя (минимум 2 символа).";
    return;
  }

  const phone = normalizePhone(phoneRaw);
  if (!phone) {
    errorEl.textContent = "Проверьте телефон: нужно 7–15 цифр.";
    return;
  }

  if (!serviceId) {
    errorEl.textContent = "Выберите услугу или пункт «Другое».";
    return;
  }

  const serviceTitle =
    business.services.find((s) => s.id === serviceId)?.title ?? "Не указана";

  successEl.innerHTML = `
    <strong>Заявка принята (демо сайта)</strong><br />
    Бренд: ${business.brandName}<br />
    Имя: ${name}<br />
    Телефон: ${phone}<br />
    Услуга: ${serviceTitle}<br />
    Комментарий: ${comment}<br />
    <a href="${telegramBotUrl}" target="_blank" rel="noopener noreferrer">Продолжить в мессенджере</a>
  `;
  form.classList.add("is-success");
});
