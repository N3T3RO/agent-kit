#!/usr/bin/env node
import { readFileSync, statSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.KIT_READ_GUARD === "off") process.exit(0);
let input;
try { input = JSON.parse(readFileSync(0, "utf8")); } catch { process.exit(0); }
const tool = input?.tool_input;
if (typeof tool?.file_path !== "string" || (Number.isInteger(tool.limit) && tool.limit > 0)) process.exit(0);
if (/\.(png|jpe?g|gif|webp|pdf|ipynb|xlsx|docx|zip)$/i.test(tool.file_path)) process.exit(0);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
try {
  const config = JSON.parse(readFileSync(resolve(root, ".agent-kit/project.json"), "utf8"));
  const maximum = Number(process.env.KIT_READ_MAX_LINES || config.readMaxLines || 400);
  if (!Number.isInteger(maximum) || maximum < 1) process.exit(0);
  const file = resolve(input.cwd || root, tool.file_path);
  const stat = statSync(file);
  if (!stat.isFile()) process.exit(0);
  // Reject very large files without loading them; do not treat binary files as text.
  let count = null;
  if (stat.size <= 8 * 1024 * 1024) {
    const bytes = readFileSync(file);
    if (bytes.includes(0)) process.exit(0);
    count = bytes.toString("utf8").split("\n").length;
    if (count <= maximum) process.exit(0);
  }
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse", permissionDecision: "deny",
      permissionDecisionReason: `${relative(root, file)} is too large${count ? ` (${count} lines)` : ""}. Search first, then Read with an offset and limit; for specifications use .agent-kit/tools/spec.mjs.`,
    },
  }));
} catch { /* Unreadable file/configuration: leave the normal permission flow unchanged. */ }
