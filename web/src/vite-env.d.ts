declare const __BUSINESS_PRESET__: string;

declare module "*.css" {}

interface ImportMetaEnv {
  readonly VITE_BUSINESS_PRESET?: string;
  readonly VITE_TELEGRAM_BOT_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
