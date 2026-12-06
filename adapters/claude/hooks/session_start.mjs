#!/usr/bin/env node
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const lines = [
  "Cross-tool kit: follow AGENTS.md and the configuration in .agent-kit/project.json.",
  "Gate: node .agent-kit/tools/gate.mjs; specification: node .agent-kit/tools/spec.mjs --toc.",
  "Full logs: .agent-kit/logs/. Claude hooks do not run automatically in other tools.",
];
if (existsSync(resolve(root, ".agent-kit/state/handoff.md"))) {
  lines.push("Handoff available: read .agent-kit/state/handoff.md before resuming.");
}
process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: lines.join("\n") },
}));
