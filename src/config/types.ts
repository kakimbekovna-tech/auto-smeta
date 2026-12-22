export interface ServiceItem {
  id: string;
  title: string;
  category: string;
  description: string;
  priceFrom: number;
  priceTo?: number;
  unit: string;
  customQuestion?: string;
}

export interface BusinessConfig {
  presetId: string;
  brandName: string;
  city: string;
  address: string;
  workingHours: string;
  phoneDisplay: string;
  /** Цифры без +, например 77001234567 — для wa.me */
  whatsappNumber: string;
  currencySymbol: string;
  welcomeText: string;
  aboutText: string;
  priceDisclaimer: string;
  services: ServiceItem[];
}

export type BusinessPresetId = "auto_service" | "renovation";
