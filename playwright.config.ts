import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
const chrome = "/usr/bin/google-chrome";
export default defineConfig({ testDir: "tests/site", testMatch: "*.spec.ts", reporter: "list",
  use: { baseURL: "http://localhost:4199", launchOptions: existsSync(chrome) ? { executablePath: chrome, args: ["--no-sandbox"] } : {} },
  webServer: { command: "npx vite preview --port 4199 --strictPort", url: "http://localhost:4199", reuseExistingServer: false } });
