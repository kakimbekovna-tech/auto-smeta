export type LeadStep =
  | "idle"
  | "waiting_service"
  | "waiting_custom"
  | "waiting_name"
  | "waiting_phone"
  | "waiting_comment";

export interface LeadDraft {
  step: LeadStep;
  serviceId?: string;
  serviceTitle?: string;
  customAnswer?: string;
  name?: string;
  phone?: string;
  comment?: string;
  photoFileId?: string;
}

export interface SessionData {
  leadDraft: LeadDraft;
}

export function createEmptyLeadDraft(partial?: Partial<LeadDraft>): LeadDraft {
  return {
    step: "idle",
    ...partial,
  };
}

export function resetLeadDraft(): LeadDraft {
  return createEmptyLeadDraft();
}
