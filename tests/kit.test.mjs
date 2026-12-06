import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, symlinkSync, rmSync, cpSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const distribution = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const installer = join(distribution, "install.mjs");
mkdirSync("/tmp/opencode", { recursive: true });
const node = (args, options = {}) => spawnSync(process.execPath, args, {
  encoding: "utf8", timeout: 30000, ...options,
});
function fixture(t, args = ["--tools", "all"]) {
  const root = mkdtempSync("/tmp/opencode/agent-kit-test-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const result = node([installer, root, ...args]);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return root;
}
function write(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}
const text = (root, path) => readFileSync(join(root, path), "utf8");
const config = (root, changes) => {
  const path = ".agent-kit/project.json";
  write(root, path, JSON.stringify({ ...JSON.parse(text(root, path)), ...changes }));
};
const tool = (root, name, args = [], options = {}) => node([join(root, `.agent-kit/tools/${name}.mjs`), ...args], {
  cwd: root, ...options,
});
const hook = (root, name, input, env = {}) => node([join(root, `.claude/hooks/agent-kit/${name}.mjs`)], {
  cwd: root, input: typeof input === "string" ? input : JSON.stringify(input),
  env: { ...process.env, KIT_FILTER: "", KIT_READ_GUARD: "", KIT_READ_MAX_LINES: "", ...env },
});
function snapshot(root, prefix = "") {
  const output = {};
  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    const path = join(prefix, entry.name);
    if (entry.isDirectory()) Object.assign(output, snapshot(root, path));
    else output[path] = text(root, path);
  }
  return output;
}

test("defaults install five adapters without domain/stack content or opencode.json", (t) => {
  const root = fixture(t, []);
  const contents = snapshot(root);
  for (const file of ["AGENTS.md", "CLAUDE.md", ".cursor/rules/agent-kit.mdc",
    ".github/copilot-instructions.md", ".opencode/commands/kit-gate.md", ".claude/commands/kit-gate.md",
    ".opencode/commands/kit-resume.md", ".claude/commands/kit-resume.md", ".agent-kit/workflows/resume.md"]) {
    assert.ok(contents[file], file);
  }
  assert.match(contents["AGENTS.md"], /^<!-- agent-kit:start -->\n# Project instructions/);
  assert.match(contents[".cursor/rules/agent-kit.mdc"], /description: Cross-tool kit rules/);
  assert.match(contents[".github/copilot-instructions.md"], /Follow the project rules/);
  for (const adapter of ["claude", "opencode"]) {
    assert.match(contents[`.${adapter}/commands/kit-resume.md`], /Read and follow `\.agent-kit\/workflows\/resume\.md`/);
    assert.equal(contents[`.${adapter}/commands/kit-lanjut.md`], undefined);
  }
  assert.equal(contents[".agent-kit/workflows/lanjut.md"], undefined);
  assert.equal(existsSync(join(root, ".claude/skills")), false);
  assert.equal(existsSync(join(root, "opencode.json")), false);
  assert.doesNotMatch(contents["AGENTS.md"], /pandawa|ATM|Next\.js|600 ATM/i);
  assert.deepEqual(JSON.parse(contents[".agent-kit/project.json"]).gate, []);
  assert.equal(JSON.parse(contents[".claude/settings.json"]).permissions, undefined);
  assert.match(contents["CLAUDE.md"], /@AGENTS\.md/);
});

test("adapters can be selected and added; --check uses the manifest", (t) => {
  const root = fixture(t, ["--tools", "codex"]);
  assert.equal(existsSync(join(root, ".claude")), false);
  assert.equal(existsSync(join(root, ".opencode")), false);
  assert.equal(node([installer, root, "--tools", "opencode"]).status, 0);
  assert.deepEqual(JSON.parse(text(root, ".agent-kit/install.json")).tools, ["codex", "opencode"]);
  assert.equal(node([installer, root, "--check"]).status, 0);
});

test("reinstallation and --check are idempotent and preserve user content and settings", (t) => {
  const root = fixture(t, ["--tools", "codex"]);
  write(root, "AGENTS.md", "# User rules\nDo not change this.\n");
  write(root, "CLAUDE.md", "# User Claude instructions\n");
  write(root, ".github/copilot-instructions.md", "# User Copilot instructions\n");
  const custom = {
    model: "custom", env: { CUSTOM: "yes" }, permissions: { deny: ["Read(.env)"] },
    hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo existing" }] }] },
  };
  write(root, ".claude/settings.json", JSON.stringify(custom));
  let result = node([installer, root, "--tools", "all"]);
  assert.equal(result.status, 0, result.stderr);
  const settings = JSON.parse(text(root, ".claude/settings.json"));
  assert.equal(settings.model, "custom");
  assert.deepEqual(settings.permissions, custom.permissions);
  assert.deepEqual(settings.env, custom.env);
  assert.equal(settings.hooks.PreToolUse[0].hooks[0].command, "echo existing");
  assert.match(text(root, "AGENTS.md"), /^# User rules\nDo not change this\./);
  assert.match(text(root, "CLAUDE.md"), /^# User Claude instructions/);
  assert.match(text(root, ".github/copilot-instructions.md"), /^# User Copilot instructions/);
  const before = snapshot(root);
  result = node([installer, root]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(snapshot(root), before);
  result = node([installer, root, "--check"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(snapshot(root), before);
});

test("user tools are preserved, --check detects changes, and --force creates backups", (t) => {
  const root = fixture(t, ["--tools", "codex"]);
  const path = ".agent-kit/tools/quiet.mjs";
  write(root, path, "// user content\n");
  assert.equal(node([installer, root]).status, 0);
  assert.equal(text(root, path), "// user content\n");
  assert.equal(node([installer, root, "--check"]).status, 1);
  assert.equal(node([installer, root, "--force"]).status, 0);
  const backup = readdirSync(join(root, ".agent-kit/tools")).find((name) => name.startsWith("quiet.mjs.bak-"));
  assert.ok(backup);
  assert.equal(text(root, `.agent-kit/tools/${backup}`), "// user content\n");
  assert.equal(node([installer, root, "--check"]).status, 0);
});

test("custom project configuration passes --check without changes", (t) => {
  const root = fixture(t, ["--tools", "codex"]);
  config(root, { name: "Python", spec: "docs/spec.md", gate: [
    { name: "test", command: "python3", args: ["-m", "pytest"], cwd: "backend" },
  ] });
  const before = snapshot(root);
  assert.equal(node([installer, root, "--check"]).status, 0);
  assert.deepEqual(snapshot(root), before);
});

test("invalid settings JSON does not cause a partial installation", (t) => {
  const root = fixture(t, ["--tools", "codex"]);
  write(root, ".claude/settings.json", "{bad json");
  const before = snapshot(root);
  const result = node([installer, root, "--tools", "all"]);
  assert.equal(result.status, 2);
  assert.deepEqual(snapshot(root), before);
});

test("a directory at .gitignore is rejected before writing", (t) => {
  const root = fixture(t, ["--tools", "codex"]);
  rmSync(join(root, ".gitignore"));
  mkdirSync(join(root, ".gitignore"));
  const before = snapshot(root);
  assert.equal(node([installer, root, "--tools", "all"]).status, 2);
  assert.deepEqual(snapshot(root), before);
});

test("target paths with spaces, apostrophes, and relative arguments are supported", (t) => {
  const root = fixture(t, ["--tools", "codex"]);
  const target = join(root, "project 'space'");
  const result = node([installer, "project 'space'", "--tools", "all"], { cwd: root });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(node([installer, target, "--check"]).status, 0);
  config(target, { gate: [{ name: "ok", command: process.execPath, args: ["-e", "console.log('passed')"] }] });
  assert.equal(tool(target, "gate").status, 0);
  if (process.platform !== "win32") {
    const wrapped = JSON.parse(hook(target, "compact_bash", {
      tool_input: { command: "go test ./..." },
    }).stdout).hookSpecificOutput.updatedInput.command;
    assert.ok(wrapped.includes("'\\''"));
  }
});

test("invalid gate configuration is rejected before writing or running steps", (t) => {
  const root = fixture(t);
  config(root, { gate: [{ name: "bad", command: "node", args: "not array" }] });
  const before = snapshot(root);
  assert.equal(node([installer, root]).status, 2);
  assert.deepEqual(snapshot(root), before);
  const result = tool(root, "gate");
  assert.equal(result.status, 2);
  assert.match(result.stderr, /args/);
});

test("malformed instruction blocks are rejected without partial changes", (t) => {
  const root = fixture(t);
  write(root, "AGENTS.md", "<!-- agent-kit:start -->\npartial");
  const before = snapshot(root);
  assert.equal(node([installer, root]).status, 2);
  assert.deepEqual(snapshot(root), before);
});

test("invalid flags are rejected; --check does not create a missing target directory", (t) => {
  const root = fixture(t);
  const missing = join(root, "missing");
  for (const flags of [["--check"], ["--tools", "unknown"], ["--profile", "generic"],
    ["--unknown"], ["--tools"], ["--check", "--force"],
    ["--profile", "custom", "--tools", "all"]]) {
    const result = node([installer, missing, ...flags]);
    assert.equal(result.status, 2, JSON.stringify(flags));
    assert.equal(existsSync(missing), false);
  }
});

test("target symlinks are rejected, including dangling symlinks", (t) => {
  if (process.platform === "win32") return t.skip("symlink permissions");
  const root = fixture(t, ["--tools", "codex"]);
  const outside = join(root, "outside");
  mkdirSync(outside);
  const before = text(root, "AGENTS.md");
  symlinkSync(join(outside, "missing"), join(root, ".github"));
  const result = node([installer, root, "--tools", "copilot"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /symlink/);
  assert.equal(text(root, "AGENTS.md"), before);
});

test("an empty gate is not a pass", (t) => {
  const root = fixture(t);
  const result = tool(root, "gate");
  assert.equal(result.status, 2);
  assert.match(result.stderr, /NOT CONFIGURED/);
  assert.equal(existsSync(join(root, ".agent-kit/logs")), false);
});

test("quiet preserves cwd, literal argv, exit codes, and full logs", (t) => {
  const root = fixture(t);
  mkdirSync(join(root, "sub folder"));
  const literal = "a b; $(not-a-command) \"quote\"";
  const result = tool(root, "quiet", ["--", process.execPath, "-e",
    "console.log(process.cwd()); console.log(process.argv[1]); console.error('FAILED sample'); process.exit(7)", literal],
  { cwd: join(root, "sub folder") });
  assert.equal(result.status, 7);
  assert.match(result.stdout, /exit 7/);
  const logs = readdirSync(join(root, ".agent-kit/logs"));
  assert.equal(logs.length, 1);
  const log = text(root, `.agent-kit/logs/${logs[0]}`);
  assert.ok(log.includes(join(root, "sub folder")));
  assert.ok(log.includes(literal));
  assert.ok(log.includes("FAILED sample"));
  assert.equal(tool(root, "quiet", ["echo"]).status, 2);
});

test("quiet bounds output without truncating logs", (t) => {
  const root = fixture(t);
  const result = tool(root, "quiet", ["--", process.execPath, "-e",
    "for(let i=0;i<10000;i++) console.log('record '+i); console.error('ERROR last');"]);
  assert.equal(result.status, 0);
  assert.ok(result.stdout.length < 15000);
  assert.match(result.stdout, /ERROR last/);
  const log = text(root, `.agent-kit/logs/${readdirSync(join(root, ".agent-kit/logs"))[0]}`);
  assert.match(log, /record 0\n/);
  assert.match(log, /record 9999\n/);
});

test("quiet --format uses language parsers while preserving exit codes and full logs", (t) => {
  const root = fixture(t);
  for (const format of ["rust", "python", "javascript", "go", "php", "java", "dotnet"]) {
    const path = join(distribution, `tests/fixtures/output/${format}.txt`);
    const input = readFileSync(path, "utf8");
    const result = tool(root, "quiet", ["--format", format, "--", process.execPath, "-e",
      "process.stdout.write(require('fs').readFileSync(process.argv[1])); process.exit(7);", path]);
    assert.equal(result.status, 7, result.stderr);
    assert.match(result.stdout, new RegExp(`format: ${format}`));
    assert.match(result.stdout, /exit 7/);
    assert.doesNotMatch(result.stdout, /generic fallback/);
    const match = result.stdout.match(/log: (.+)\n/);
    assert.ok(match);
    assert.ok(text(root, match[1]).includes(input), format);
  }
  const generic = tool(root, "quiet", ["--format", "generic", "--", process.execPath, "-e", "console.log('test result: ok. 3 passed')"]);
  assert.match(generic.stdout, /format: generic/);
  assert.equal(generic.status, 0);
  const invalid = tool(root, "quiet", ["--format", "unknown", "--", process.execPath, "-e",
    "require('fs').writeFileSync('never-format','bad')"]);
  assert.equal(invalid.status, 2);
  assert.equal(existsSync(join(root, "never-format")), false);
});

test("gate supports per-step formats and rejects invalid formats before running any step", (t) => {
  const root = fixture(t);
  config(root, { gate: [{
    name: "custom test", command: process.execPath,
    args: ["-e", "console.log('Ran 3 tests in 0.005s\\nOK')"], format: "python",
  }] });
  let result = tool(root, "gate");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /format: python/);
  assert.match(result.stdout, /Ran 3 tests/);
  config(root, { gate: [
    { name: "must not run", command: process.execPath, args: ["-e", "require('fs').writeFileSync('never-gate','bad')"] },
    { name: "invalid", command: process.execPath, args: [], format: "invalid" },
  ] });
  result = tool(root, "gate");
  assert.equal(result.status, 2);
  assert.equal(existsSync(join(root, "never-gate")), false);
});

test("a missing executable produces failure, not success", (t) => {
  const root = fixture(t);
  const result = tool(root, "quiet", ["--", "agent-kit-nonexistent-command"]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /ENOENT/);
});

test("gate runs all steps with the correct root/cwd without hiding failures", (t) => {
  const root = fixture(t);
  mkdirSync(join(root, "backend"));
  config(root, { gate: [
    { name: "fail", command: process.execPath, args: ["-e", "console.log('FAIL'); process.exit(3)"] },
    { name: "cwd", command: process.execPath, args: ["-e", "console.log(process.cwd())"], cwd: "backend" },
  ] });
  const result = tool(root, "gate", [], { cwd: join(root, "backend") });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /FAIL fail/);
  assert.match(result.stdout, /OK cwd/);
  assert.ok(result.stdout.includes(join(root, "backend")));
  assert.match(result.stdout, /1 failed\/2 steps/);
  config(root, { gate: [{ name: "ok", command: process.execPath, args: ["-e", "process.exit(0)"] }] });
  assert.equal(tool(root, "gate").status, 0);
});

test("interrupted processes do not report a pass or run subsequent gate steps", (t) => {
  if (process.platform === "win32") return t.skip("POSIX signals");
  const root = fixture(t);
  config(root, { gate: [
    { name: "interrupt", command: process.execPath, args: ["-e", "process.kill(process.pid, 'SIGTERM')"] },
    { name: "never", command: process.execPath, args: ["-e", "require('fs').writeFileSync('never','bad')"] },
  ] });
  const result = tool(root, "gate");
  assert.equal(result.status, 143);
  assert.doesNotMatch(result.stdout, /QUALITY GATE: PASS/);
  assert.equal(existsSync(join(root, "never")), false);
});

test("spec reads Markdown headings, ignores fenced code, and selects section numbers", (t) => {
  const root = fixture(t);
  config(root, { spec: "docs/spec.md" });
  write(root, "docs/spec.md", "# Project\n## 1. Intro\nHello\n```\n## Fake\n```\n## 2. Auth\n### 2.1 Login\nSecure token\n## Conclusion\nBye\n");
  let result = tool(root, "spec", ["--toc"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /2\.1 Login/);
  assert.doesNotMatch(result.stdout, /Fake/);
  result = tool(root, "spec", ["2.1"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Secure token/);
  assert.doesNotMatch(result.stdout, /Conclusion/);
  assert.equal(tool(root, "spec", ["2.1 Login"]).status, 0);
  assert.match(tool(root, "spec", ["--grep", "Secure token"]).stdout, /Secure token/);
  assert.match(tool(root, "spec", ["--grep", ".*"]).stdout, /no matches/);
});

test("spec rejects missing configuration, ambiguous/oversized sections, and missing paths", (t) => {
  const root = fixture(t);
  assert.equal(tool(root, "spec", ["--toc"], { env: { ...process.env, KIT_SPEC: "" } }).status, 2);
  config(root, { spec: "spec.md" });
  assert.equal(tool(root, "spec", ["--toc"]).status, 2);
  write(root, "spec.md", "# Same\nA\n# Same\nB\n");
  assert.equal(tool(root, "spec", ["Same"]).status, 2);
  write(root, "spec.md", "# Big\n" + "line\n".repeat(500));
  assert.equal(tool(root, "spec", ["Big"]).status, 2);
  write(root, "other.md", "# Override\nvalue\n");
  assert.equal(tool(root, "spec", ["Override"], { env: { ...process.env, KIT_SPEC: "other.md" } }).status, 0);
  assert.equal(tool(root, "spec", ["--help"]).status, 0);
});

test("the Bash hook wraps simple commands, preserves metadata, and never grants permission", (t) => {
  if (process.platform === "win32") return t.skip("automatic wrapping disabled on Windows");
  const root = fixture(t);
  for (const command of ["cargo test --workspace", "npm test", "pnpm run lint", "go test ./...", "python3 -m pytest",
    "tsc --noEmit", "npx vitest run", "node --test", "vendor/bin/phpunit", "php artisan test",
    "mvn test", "./gradlew check", "dotnet test"]) {
    const result = hook(root, "compact_bash", { tool_input: { command, timeout: 1000 } });
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout).hookSpecificOutput;
    assert.equal(output.hookEventName, "PreToolUse");
    assert.match(output.updatedInput.command, /quiet\.mjs/);
    assert.equal(output.updatedInput.timeout, 1000);
    assert.equal(output.permissionDecision, undefined);
  }
});

test("the Bash hook fails open for complex commands, invalid JSON, and bypass settings", (t) => {
  const root = fixture(t);
  for (const command of ["git status", "npm test && echo x", "npm test | head", "npm test >out",
    "npm test $(touch bad)", "npm test `touch bad`", "npm test & echo bad", "npm test\npwd",
    "npm test 'quoted'", "KIT_RAW=1 npm test", "npm install", "cargo test; pwd", "cargo test --test *"]) {
    assert.equal(hook(root, "compact_bash", { tool_input: { command } }).stdout, "", command);
  }
  assert.equal(hook(root, "compact_bash", "{").stdout, "");
  assert.equal(hook(root, "compact_bash", { tool_input: { command: "npm test" } }, { KIT_FILTER: "off" }).stdout, "");
});

test("the Read hook rejects large unbounded reads and respects cwd/config/bypass", (t) => {
  const root = fixture(t);
  write(root, "docs/large.md", "line\n".repeat(500));
  const input = { cwd: join(root, "docs"), tool_input: { file_path: "large.md" } };
  const denied = JSON.parse(hook(root, "guard_read", input).stdout).hookSpecificOutput;
  assert.equal(denied.permissionDecision, "deny");
  assert.match(denied.permissionDecisionReason, /is too large \(501 lines\)\. Search first/);
  assert.equal(hook(root, "guard_read", { ...input, tool_input: { file_path: "large.md", limit: 100 } }).stdout, "");
  assert.equal(hook(root, "guard_read", input, { KIT_READ_GUARD: "off" }).stdout, "");
  assert.equal(hook(root, "guard_read", input, { KIT_READ_MAX_LINES: "1000" }).stdout, "");
  assert.equal(hook(root, "guard_read", "{").stdout, "");
  config(root, { readMaxLines: 1000 });
  assert.equal(hook(root, "guard_read", input).stdout, "");
});

test("SessionStart mentions a shared handoff only when one exists", (t) => {
  const root = fixture(t);
  let output = JSON.parse(hook(root, "session_start", {}).stdout).hookSpecificOutput;
  assert.doesNotMatch(output.additionalContext, /Handoff available/);
  write(root, ".agent-kit/state/handoff.md", "resume testing");
  output = JSON.parse(hook(root, "session_start", {}).stdout).hookSpecificOutput;
  assert.match(output.additionalContext, /\.agent-kit\/state\/handoff\.md/);
});

test("the standalone distribution has no domain template, installer, or profile option", () => {
  assert.equal(existsSync(join(distribution, "template")), false);
  const help = node([installer, "--help"]);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /^usage: node install.mjs <directory>/);
  assert.doesNotMatch(help.stdout, /--profile/);
  assert.deepEqual(readdirSync(distribution).filter((name) => /^install.*\.mjs$/.test(name)), ["install.mjs"]);
});

test("the kit can be copied and installed without companion directories", (t) => {
  const root = fixture(t, ["--tools", "codex"]);
  const standalone = join(root, "standalone");
  mkdirSync(standalone);
  for (const name of ["core", "adapters", "install.mjs", "README.md"]) {
    cpSync(join(distribution, name), join(standalone, name), { recursive: true });
  }
  const project = join(root, "project");
  let result = node([join(standalone, "install.mjs"), project, "--tools", "all"], { cwd: standalone });
  assert.equal(result.status, 0, result.stderr);
  result = node([join(standalone, "install.mjs"), project, "--check"], { cwd: standalone });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(join(project, ".agent-kit/tools/summaries/python.mjs")));
  assert.deepEqual(JSON.parse(text(project, ".agent-kit/install.json")), {
    version: 1, tools: ["claude", "opencode", "codex", "cursor", "copilot"],
  });
});
