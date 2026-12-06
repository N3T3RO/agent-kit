import { spawn } from "node:child_process";
import { mkdirSync, openSync, closeSync, writeSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join, relative } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { root } from "./config.mjs";
import { createSummarizer, stripAnsi } from "./summaries/index.mjs";

export { stripAnsi };

// Stream full logs to disk; language-aware summaries and fallback use bounded buffers.
export async function run(command, args, cwd = process.cwd(), format = "auto") {
  const summarizer = createSummarizer(command, args, format);
  const directory = join(root, ".agent-kit/logs");
  mkdirSync(directory, { recursive: true });
  const log = join(directory, `${Date.now()}-${randomUUID()}.log`);
  const fd = openSync(log, "wx", 0o600);
  const started = Date.now();
  const decoders = { stdout: new StringDecoder("utf8"), stderr: new StringDecoder("utf8") };
  const pending = { stdout: "", stderr: "" };
  function receive(chunk, stream) {
    writeSync(fd, chunk);
    const lines = (pending[stream] + decoders[stream].write(chunk)).split("\n");
    pending[stream] = lines.pop();
    for (const text of lines) summarizer.push(text, stream);
    // A single long line must not cause unbounded buffer growth.
    if (pending[stream].length > 4000) {
      summarizer.push(pending[stream], stream);
      pending[stream] = "";
    }
  }
  writeSync(fd, `$ ${JSON.stringify([command, ...args])}\n`);
  let spawnError;
  const child = spawn(command, args, {
    cwd, shell: false, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
  });
  const forward = (signal) => { child.kill(signal); };
  const onInt = () => forward("SIGINT");
  const onTerm = () => forward("SIGTERM");
  process.on("SIGINT", onInt);
  process.on("SIGTERM", onTerm);
  child.stdout.on("data", (chunk) => receive(chunk, "stdout"));
  child.stderr.on("data", (chunk) => receive(chunk, "stderr"));
  child.on("error", (error) => { spawnError = error; });
  const result = await new Promise((resolve) => {
    child.on("close", (code, signal) => resolve({ code, signal }));
  });
  process.off("SIGINT", onInt);
  process.off("SIGTERM", onTerm);
  for (const stream of ["stdout", "stderr"]) summarizer.push(pending[stream] + decoders[stream].end(), stream);
  const code = Number.isInteger(result.code) && result.code >= 0
    ? result.code
    : result.signal === "SIGINT" ? 130 : result.signal === "SIGTERM" ? 143 : 1;
  if (spawnError) {
    writeSync(fd, `\n${spawnError.message}\n`);
    summarizer.push(spawnError.message, "stderr");
  }
  writeSync(fd, `\n# exit ${code}${result.signal ? `, signal ${result.signal}` : ""}\n`);
  closeSync(fd);
  console.log(`$ ${JSON.stringify([command, ...args])}`);
  console.log(`exit ${code} · ${((Date.now() - started) / 1000).toFixed(1)}s · log: ${relative(root, log).replace(/\\/g, "/")}`);
  const summary = summarizer.finish(code).join("\n");
  // Bound the character count as well as the number of lines.
  console.log(summary.length > 16000
    ? `${summary.slice(0, 7000)}\n… summary truncated; see the full log …\n${summary.slice(-8500)}`
    : summary || "(no output; check the exit code)");
  console.log("(summary; full log saved; test results are quoted, process status follows the exit code)");
  return code;
}
