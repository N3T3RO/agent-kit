import rust from "./rust.mjs";
import python from "./python.mjs";
import javascript from "./javascript.mjs";
import go from "./go.mjs";
import php from "./php.mjs";
import java from "./java.mjs";
import dotnet from "./dotnet.mjs";

const adapters = { rust, python, javascript, go, php, java, dotnet };
export const formats = ["auto", "generic", ...Object.keys(adapters)];
export const stripAnsi = (text) => text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "");

// Match known executables/subcommands instead of guessing the stack from repository contents.
export function detectFormat(command, args) {
  const program = command.replace(/\\/g, "/").split("/").pop().replace(/\.(?:exe|cmd|bat)$/i, "").toLowerCase();
  if (program === "cargo" && args.some((arg) => ["test", "nextest", "build", "check", "clippy", "fmt"].includes(arg))) return "rust";
  if (["pytest", "py.test", "ruff"].includes(program)) return "python";
  if (/^python(?:\d+(?:\.\d+)*)?$/.test(program)) {
    const module = args.indexOf("-m");
    if (module >= 0 && ["pytest", "unittest", "ruff"].includes(args[module + 1])) return "python";
  }
  if (["npm", "pnpm", "yarn", "bun", "bunx", "npx", "tsc", "eslint", "prettier", "jest", "vitest", "tsx"].includes(program)) return "javascript";
  if (program === "node" && args.includes("--test")) return "javascript";
  if (program === "go" && ["test", "build", "vet"].includes(args[0])) return "go";
  if (["phpunit", "pest", "phpstan"].includes(program)) return "php";
  if (program === "php" && args.some((arg) => /(?:^|[/\\])(?:phpunit|pest|phpstan)(?:\.phar)?$/.test(arg) ||
      (arg === "artisan" && args.includes("test")))) return "php";
  if (["mvn", "mvnw", "gradle", "gradlew"].includes(program)) return "java";
  if (program === "dotnet" && ["test", "build"].includes(args[0])) return "dotnet";
  return "generic";
}

const commonDiagnostic = /^(?:(?:error|warning)(?:\[[^\]]+\])?:|(?:[\w.]+Error|Exception):|FAIL(?:ED)?\b|FATAL\b|panic:)/i;
const genericSignal = /\b(error|failed|failure|panic|fatal|exception|passed|tests?|warning)\b/i;

function boundedPush(list, value, maximum) {
  list.push(value);
  if (list.length > maximum) list.shift();
}

// Quote original results; do not sum potentially duplicated footers.
// Memory remains bounded even when a process produces millions of lines.
export function createSummarizer(command, args, requested = "auto") {
  if (!formats.includes(requested)) throw new Error(`unknown format: ${requested}; choose ${formats.join(", ")}`);
  const format = requested === "auto" ? detectFormat(command, args) : requested;
  const adapter = adapters[format];
  const tail = [];
  const signals = [];
  const summaries = [];
  const diagnostics = [];
  const streams = new Map();
  let omittedSummaries = 0;
  let omittedDiagnostics = 0;
  let recognized = false;

  function push(text, stream = "stdout") {
    const original = stripAnsi(text).replace(/\r/g, "").slice(0, 1000);
    const clean = original.trim();
    if (!clean) return;
    boundedPush(tail, original, 40);
    if (genericSignal.test(clean)) boundedPush(signals, original, 30);
    if (!adapter) return;
    if (!streams.has(stream)) streams.set(stream, { before: [], active: null });
    const state = streams.get(stream);
    const footer = adapter.summary.test(clean);
    const diagnostic = adapter.diagnostic.test(original) || adapter.diagnostic.test(clean);
    if (footer) {
      recognized = true;
      if (summaries.length === 24) omittedSummaries++;
      boundedPush(summaries, clean, 24);
    }
    if (diagnostic || commonDiagnostic.test(clean)) {
      if (diagnostic) recognized = true;
      if (diagnostics.length < 12) {
        state.active = { rows: [...state.before, original], remaining: 4 };
        diagnostics.push(state.active);
      } else {
        omittedDiagnostics++;
        state.active = null;
      }
    } else if (state.active && state.active.remaining > 0 && !footer && !adapter.noise.test(original) && !adapter.noise.test(clean)) {
      state.active.rows.push(original);
      state.active.remaining--;
    }
    if (!adapter.noise.test(original) && !adapter.noise.test(clean)) {
      boundedPush(state.before, original, 2);
    }
  }

  function finish(code) {
    const generic = [...new Set([...signals, ...tail])];
    if (!adapter || !recognized) {
      return [
        `format: ${format}${adapter ? " · unrecognized output; generic fallback" : ""}`,
        ...generic,
      ];
    }
    const lines = [`format: ${format} · ${adapter.label}`, ...summaries];
    if (omittedSummaries) lines.push(`… ${omittedSummaries} earlier result lines omitted; see the log`);
    // Identical footers may belong to different targets; deduplicate only context excerpts.
    const seen = new Set(summaries);
    function unseen(rows) {
      return rows.filter((row) => {
        const key = row.trim();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    const details = unseen(diagnostics.flatMap((block) => block.rows));
    if (details.length) lines.push("diagnostics (excerpts):", ...details);
    if (omittedDiagnostics) lines.push(`… ${omittedDiagnostics} additional diagnostics; see the log`);
    // The exit status is authoritative; successful-looking footers cannot hide a failure.
    if (code !== 0) {
      const ending = unseen(tail.filter((row) => !adapter.noise.test(row) && !adapter.noise.test(row.trim())).slice(-12));
      lines.push(`process failed (exit ${code}); footers do not guarantee success`);
      if (ending.length) lines.push("final output from failed process:", ...ending);
    }
    return lines;
  }
  return { format, push, finish };
}
