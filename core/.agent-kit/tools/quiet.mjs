#!/usr/bin/env node
import { run } from "./run.mjs";
import { formats } from "./summaries/index.mjs";

const args = process.argv.slice(2);
let format = "auto";
if (args[0] === "--format") {
  args.shift();
  format = args.shift();
}
if (!formats.includes(format)) {
  console.error(`quiet: unknown format; choose ${formats.join(", ")}`);
  process.exit(2);
}
if (args.shift() !== "--" || !args[0]) {
  console.error("usage: node .agent-kit/tools/quiet.mjs [--format auto|generic|rust|python|javascript|go|php|java|dotnet] -- <program> <args...>");
  process.exit(2);
}
try {
  process.exitCode = await run(args.shift(), args, process.cwd(), format);
} catch (error) {
  console.error(`quiet: ${error.message}`);
  process.exitCode = 1;
}
