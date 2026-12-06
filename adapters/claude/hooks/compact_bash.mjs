#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Fail open. Only simple commands: no shell expansion, quoting, pipes, or chaining.
// Never emit permissionDecision: allow.
if (process.env.KIT_FILTER === "off" || process.platform === "win32") process.exit(0);
let input;
try { input = JSON.parse(readFileSync(0, "utf8")); } catch { process.exit(0); }
const command = input?.tool_input?.command;
if (typeof command !== "string" || !/^[A-Za-z0-9_./:@%+=, -]+$/.test(command)) process.exit(0);
const args = command.trim().split(/ +/);
const plain = args.join(" ");
const supported = [
  /^cargo (?:test|check|clippy|build)(?: |$)/,
  /^(?:npm|pnpm|yarn|bun) (?:run )?(?:test|lint|build|typecheck)(?: |$)/,
  /^go (?:test|build|vet)(?: |$)/,
  /^(?:pytest|ruff)(?: |$)/,
  /^python3? -m (?:pytest|unittest)(?: |$)/,
  /^(?:tsc|eslint|prettier|jest|vitest)(?: |$)/,
  /^node --test(?: |$)/,
  /^(?:npx|pnpm exec|bunx) (?:tsc|eslint|prettier|jest|vitest)(?: |$)/,
  /^(?:\.\/)?(?:vendor\/bin\/)?(?:phpunit|pest|phpstan)(?: |$)/,
  /^php (?:(?:vendor\/bin\/)?(?:phpunit|pest|phpstan)(?:\.phar)?|artisan test)(?: |$)/,
  /^(?:mvn|\.\/mvnw|gradle|\.\/gradlew) (?:test|check|verify|build)(?: |$)/,
  /^dotnet (?:test|build)(?: |$)/,
];
if (!supported.some((pattern) => pattern.test(plain))) process.exit(0);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const quote = (text) => `'${text.replace(/'/g, "'\\''")}'`;
const wrapped = ["node", resolve(root, ".agent-kit/tools/quiet.mjs"), "--", ...args].map(quote).join(" ");
process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: "PreToolUse",
    updatedInput: { ...input.tool_input, command: wrapped },
  },
}));
