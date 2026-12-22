import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(rootDir, "..");

export default defineConfig(({ mode }) => {
  // Подтягиваем BUSINESS_PRESET из process.env или корневого .env
  const rootEnv = loadEnv(mode, repoRoot, "");
  const preset =
    process.env.VITE_BUSINESS_PRESET ||
    process.env.BUSINESS_PRESET ||
    rootEnv.VITE_BUSINESS_PRESET ||
    rootEnv.BUSINESS_PRESET ||
    "auto_service";

  return {
    root: ".",
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      fs: {
        allow: [repoRoot],
      },
    },
    resolve: {
      alias: {
        "@presets": path.resolve(repoRoot, "src/config/presets"),
        "@config-types": path.resolve(repoRoot, "src/config/types.ts"),
      },
    },
    define: {
      __BUSINESS_PRESET__: JSON.stringify(preset),
    },
  };
});
