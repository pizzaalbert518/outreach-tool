import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { config as dotenvConfig } from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

export async function loadRuntimeConfig() {
  const configPath = path.join(rootDir, "config", "default-config.json");
  const raw = await readFile(configPath, "utf8");
  const parsed = JSON.parse(raw);

  for (const source of parsed.sender.envSources) {
    dotenvConfig({ path: path.resolve(rootDir, source), override: false });
  }

  return parsed;
}

export function getRootDir() {
  return rootDir;
}
