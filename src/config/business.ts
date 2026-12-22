import { env } from "./env.js";
import { getPreset } from "./presets/index.js";
import type { ServiceItem } from "./types.js";

export type { BusinessConfig, BusinessPresetId, ServiceItem } from "./types.js";
export { PRESETS, getPreset } from "./presets/index.js";

/** Активный white-label конфиг ниши (выбирается через BUSINESS_PRESET). */
export const business = getPreset(env.businessPreset);

export const OTHER_SERVICE_ID = "other";
export const OTHER_SERVICE_TITLE = "Другое / Нужна консультация";

export function findServiceById(id: string): ServiceItem | undefined {
  return business.services.find((s) => s.id === id);
}

export function formatPriceRange(
  from: number,
  to: number | undefined,
  unit?: string,
  currencySymbol = business.currencySymbol,
): string {
  const fromText = from.toLocaleString("ru-RU");
  if (to === undefined || to === from) {
    const base = from === 0 ? "по запросу" : `от ${fromText} ${currencySymbol}`;
    return unit ? `${base} (${unit})` : base;
  }
  const toText = to.toLocaleString("ru-RU");
  const base = `${fromText}–${toText} ${currencySymbol}`;
  return unit ? `${base} (${unit})` : base;
}

export function estimatedPriceForService(service: ServiceItem | undefined): string {
  if (!service) return "по запросу";
  return formatPriceRange(service.priceFrom, service.priceTo, service.unit);
}
