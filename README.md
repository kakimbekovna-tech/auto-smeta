# АвтоСмета 24/7 — white-label B2B бот

Коробочный Telegram-бот на **Node.js / TypeScript / grammY** для приёма и квалификации заявок (СТО, детейлинг, ремонт, мебель и др.).

Ниша, тексты, услуги и цены меняются через пресет/`BusinessConfig` — без правки хендлеров.

## Возможности

- White-label пресеты: `auto_service`, `renovation` (`BUSINESS_PRESET`)
- SQLite-хранилище лидов (не теряются, если чат «уехал вверх»)
- Умная квалификация: услуга → уточняющий вопрос → имя → телефон → комментарий/фото
- Антидубль: не чаще 1 заявки / 3 минуты с одного Telegram-аккаунта
- Карточка менеджеру с WhatsApp-ссылкой и кнопками статусов
- `/stats` и `/export` (CSV UTF-8 BOM для Excel)

## Быстрый запуск под нового клиента за 10 минут

### 1. Создайте бота

1. Откройте [@BotFather](https://t.me/BotFather) → `/newbot`
2. Скопируйте `BOT_TOKEN`

### 2. Узнайте ID чата менеджеров

1. Создайте рабочую группу / используйте личный чат
2. Добавьте бота в группу (если группа) и дайте право писать
3. Узнайте ID через [@userinfobot](https://t.me/userinfobot) или аналоги

### 3. Заполните `.env`

```bash
copy .env.example .env
```

Обязательно:

```env
BOT_TOKEN=...
TELEGRAM_ADMIN_CHAT_ID=...
ADMIN_IDS=ваш_telegram_id
BUSINESS_PRESET=auto_service
DB_PATH=./data/leads.sqlite
```

Для демо ремонта квартир:

```env
BUSINESS_PRESET=renovation
```

### 4. Настройте услуги и цены (без кода логики)

Правьте пресеты:

- `src/config/presets/auto_service.ts` — СТО / детейлинг
- `src/config/presets/renovation.ts` — ремонт / мебель

Меняйте: `brandName`, `city`, `address`, `workingHours`, `phoneDisplay`, `whatsappNumber`, `currencySymbol`, тексты и `services[]` (цены, `unit`, `customQuestion`).

### 5. Запуск

```bash
npm install
npm run dev
```

Прод:

```bash
npm run build
npm start
```

### Docker

```bash
docker compose up -d --build
```

SQLite сохраняется в volume `autosmeta-data` (`DB_PATH=/data/leads.sqlite`). Логи ротируются (10 MB × 5 файлов).

## Команды

| Команда | Кто | Что делает |
| --- | --- | --- |
| `/start` | клиент | главное меню |
| `/stats` | админ | сводка по заявкам |
| `/export` | админ | CSV всех лидов |

Админ: ID из `ADMIN_IDS` **или** сообщение из чата `TELEGRAM_ADMIN_CHAT_ID`.

## Структура

```text
src/
  config/          # env + BusinessConfig + пресеты ниш
  db/              # SQLite init + leads repository
  handlers/        # start, sections, leadFlow, admin*
  keyboards/
  lib/             # phone, HTML, карточка, доступ админа
  types/
```

## Требования

- Node.js **≥ 22.13** (используется встроенный `node:sqlite`)
- Telegram Bot Token

## Проверка

```bash
npm run typecheck
npm run build
```

## Веб-лендинг (тот же пресет)

Лендинг в `web/` читает те же файлы пресетов, что и бот (`src/config/presets/*`).

```bash
# в корневом .env уже есть BUSINESS_PRESET — Vite подхватит его
npm run web
```

Переопределение только для сайта:

```env
VITE_BUSINESS_PRESET=renovation
VITE_TELEGRAM_BOT_URL=https://t.me/your_bot
```

## Ограничения текущей коробки

- Session FSM персистентна в SQLite (TTL 7 дней), но **антидубль/submit-lock** всё ещё в рамках одного процесса.
- Не поднимайте 2 реплики бота на одну БД без доработки блокировок.
- Для `/stats` и `/export` в личке с ботом обязательно заполните `ADMIN_IDS`.
