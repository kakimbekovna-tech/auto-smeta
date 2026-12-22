import "dotenv/config";

import type { BusinessPresetId } from "./types.js";

export type LogLevel = "info" | "error";
export type { BusinessPresetId };

export interface EnvConfig {
  botToken: string;
  adminChatId: number;
  adminIds: number[];
  businessPreset: BusinessPresetId;
  dbPath: string;
  logLevel: LogLevel;
  leadCooldownMinutes: number;
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Отсутствует обязательная переменная окружения: ${name}. Скопируйте .env.example в .env и заполните значения.`,
    );
  }
  return value;
}

function parseAdminChatId(raw: string): number {
  const id = Number(raw);
  if (!Number.isFinite(id) || !Number.isInteger(id)) {
    throw new Error(
      `TELEGRAM_ADMIN_CHAT_ID должен быть целым числом, получено: "${raw}"`,
    );
  }
  return id;
}

function parseAdminIds(raw: string | undefined): number[] {
  if (!raw?.trim()) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const id = Number(part);
      if (!Number.isFinite(id) || !Number.isInteger(id)) {
        throw new Error(`ADMIN_IDS содержит некорректный ID: "${part}"`);
      }
      return id;
    });
}

function parseLogLevel(raw: string | undefined): LogLevel {
  const level = (raw ?? "info").trim().toLowerCase();
  if (level === "info" || level === "error") {
    return level;
  }
  throw new Error(`LOG_LEVEL должен быть "info" или "error", получено: "${raw}"`);
}

function parsePreset(raw: string | undefined): BusinessPresetId {
  const value = (raw ?? "auto_service").trim();
  if (value === "auto_service" || value === "renovation") {
    return value;
  }
  throw new Error(
    `BUSINESS_PRESET должен быть "auto_service" или "renovation", получено: "${raw}"`,
  );
}

export function loadEnv(): EnvConfig {
  return {
    botToken: requireEnv("BOT_TOKEN"),
    adminChatId: parseAdminChatId(requireEnv("TELEGRAM_ADMIN_CHAT_ID")),
    adminIds: parseAdminIds(process.env.ADMIN_IDS),
    businessPreset: parsePreset(process.env.BUSINESS_PRESET),
    dbPath: process.env.DB_PATH?.trim() || "./data/leads.sqlite",
    logLevel: parseLogLevel(process.env.LOG_LEVEL),
    leadCooldownMinutes: 3,
  };
}

export const env = loadEnv();
