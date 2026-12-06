import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formats } from "./summaries/index.mjs";

// Resolve the root from the tool location, including in subdirectories and worktrees.
export const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const configPath = join(root, ".agent-kit/project.json");

export function loadConfig() {
  if (!existsSync(configPath)) throw new Error(`Configuration not found: ${configPath}`);
  return validateConfig(JSON.parse(readFileSync(configPath, "utf8")));
}

export function validateConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("project.json must be an object");
  }
  if (typeof config.name !== "string" ||
      !(config.spec === null || typeof config.spec === "string") ||
      !Number.isInteger(config.readMaxLines) || config.readMaxLines < 1 ||
      !Array.isArray(config.gate)) {
    throw new Error("project.json requires name: string, spec: string/null, positive readMaxLines, and gate: array");
  }
  for (const step of config.gate) {
    if (!step || typeof step.name !== "string" || !step.name.trim() ||
        typeof step.command !== "string" || !step.command.trim() ||
        !Array.isArray(step.args) || step.args.some((arg) => typeof arg !== "string") ||
        (step.cwd !== undefined && typeof step.cwd !== "string") ||
        (step.format !== undefined && !formats.includes(step.format))) {
      throw new Error(`Gate requires {name, command, args: string[], cwd?: string, format?: ${formats.join("|")}}`);
    }
  }
  return config;
}
