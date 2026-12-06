#!/usr/bin/env node
import { resolve } from "node:path";
import { loadConfig, root } from "./config.mjs";
import { run } from "./run.mjs";

try {
  const config = loadConfig();
  if (!config.gate.length) {
    console.error("NOT CONFIGURED: define gate steps in .agent-kit/project.json; this is not a pass.");
    process.exitCode = 2;
  } else {
    let failed = 0;
    for (const step of config.gate) {
      console.log(`=== ${step.name}`);
      const code = await run(step.command, step.args, resolve(root, step.cwd || "."), step.format || "auto");
      console.log(`${code === 0 ? "OK" : "FAIL"} ${step.name}`);
      if (code !== 0) failed++;
      if (code === 130 || code === 143) {
        process.exitCode = code;
        break;
      }
    }
    if (!process.exitCode) {
      console.log(`QUALITY GATE: ${failed ? "FAIL" : "PASS"} (${failed} failed/${config.gate.length} steps)`);
      process.exitCode = failed ? 1 : 0;
    }
  }
} catch (error) {
  console.error(`gate: ${error.message}`);
  process.exitCode = 2;
}
