import type { BusinessConfig, BusinessPresetId } from "../types.js";
import { autoServicePreset } from "./auto_service.js";
import { renovationPreset } from "./renovation.js";

export const PRESETS: Record<BusinessPresetId, BusinessConfig> = {
  auto_service: autoServicePreset,
  renovation: renovationPreset,
};

export function getPreset(id: string): BusinessConfig {
  if (id === "auto_service" || id === "renovation") {
    return PRESETS[id];
  }
  throw new Error(
    `Неизвестный BUSINESS_PRESET: "${id}". Доступны: auto_service, renovation`,
  );
}

export { autoServicePreset, renovationPreset };
export type { BusinessConfig, BusinessPresetId, ServiceItem } from "../types.js";
