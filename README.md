# Agent Kit

A standalone, context-efficient kit for different projects and AI coding tools.
It does not prescribe a domain profile, technology stack, model, or IDE extension.

## Installation

Kit requirement: **Node.js 18+**. Project languages, frameworks, and dependencies
are up to you.

```bash
# All adapters
node ~/tools/agent-kit/install.mjs /path/to/project

# Only the tools you use
node ~/tools/agent-kit/install.mjs /path/to/project --tools opencode,codex

# Verify without writing files or running project commands
node ~/tools/agent-kit/install.mjs /path/to/project --check
```

The target can be an empty directory or an existing project, but must be outside
the kit distribution directory. The installer does not change global settings,
select models, install dependencies, or execute the quality gate.

- `AGENTS.md`, `CLAUDE.md`, and Copilot instructions use marked blocks. User
  content outside those blocks is preserved; changed existing files are backed up.
- Claude hooks are merged into existing configuration without adding `allow`
  permissions or changing unrelated settings. Invalid JSON stops installation.
- Existing tools/workflows are not overwritten. `--force` replaces them with
  backups named `*.bak-<timestamp>-<pid>`. **Do not use it on a customized
  project.json** unless you intend to restore the default configuration.
- Reinstallation is idempotent. Adding `--tools` does not remove previous adapters.
- `--check` uses the last installation's tool list. Missing or changed kit
  tools/instructions fail verification. A valid customized `project.json` is allowed.
- Do not commit backups containing private configuration.

## Tool support

| Tool | Instructions | Workflows | Automatic behavior |
|---|---|---|---|
| Claude Code | `CLAUDE.md` imports `AGENTS.md` | `/kit-gate`, `/kit-spec`, `/kit-handoff`, `/kit-resume` | Bash, Read, and SessionStart hooks |
| OpenCode V2 | `AGENTS.md` | `/kit-*` commands in `.opencode/commands/` | No plugins/hooks installed |
| Codex | `AGENTS.md` | Request a workflow by path | No hooks installed |
| Cursor | `.cursor/rules/agent-kit.mdc` → `AGENTS.md` | Request a workflow by path | No hooks installed |
| GitHub Copilot | `.github/copilot-instructions.md` → `AGENTS.md` | Request a workflow by path | No hooks installed |

For tools without slash commands, ask **"run the workflow in
`.agent-kit/workflows/gate.md`"**, or run the tools directly in a terminal.
Instructions do not enforce policy. Terminal access depends on the tool's mode,
permissions, and version. Copilot autocomplete is not a terminal agent.
Claude hooks are not installed for other tools; feature parity is not implied.

OpenCode does not require `opencode.json`. Existing configuration, models, and
permissions are untouched. Commands use the V2 `.opencode/commands/` directory.

## Project configuration

Edit `.agent-kit/project.json`. Example for a JavaScript project:

```json
{
  "name": "my-application",
  "spec": "docs/spec.md",
  "readMaxLines": 400,
  "gate": [
    { "name": "lint", "command": "npm", "args": ["run", "lint"] },
    { "name": "test", "command": "npm", "args": ["test"] },
    { "name": "build web", "command": "npm", "args": ["run", "build"], "cwd": "apps/web" }
  ]
}
```

For Python, use `{"name":"test","command":"python3","args":["-m","pytest"]}`;
for Go, `{"name":"test","command":"go","args":["test","./..."]}`;
for Rust, `{"name":"test","command":"cargo","args":["test","--workspace"]}`.
There is no automatic stack detection or dependency downloading.

- `spec`: a project-root-relative path, an absolute path, or `null`.
- `gate`: sequential steps with `name`, `command`, and `args`; optional `cwd`
  relative to the root and summary `format` (default: `auto`).
  Review the configuration before running it.
- An empty gate returns **exit 2 / NOT CONFIGURED**, not a pass.
- All ordinary steps run; any failed step makes the final exit code 1.
  An interruption prevents subsequent steps from running.
- `command` is a single program and `args` is a string array, without shell
  interpretation. If needed, invoke a shell explicitly, for example:
  `"command": "bash", "args": ["scripts/check.sh"]`.
  The kit does not bypass the coding tool's permissions.

### Output summaries and logs

```bash
node .agent-kit/tools/gate.mjs
node .agent-kit/tools/quiet.mjs -- python3 -m pytest
node .agent-kit/tools/quiet.mjs -- go test ./...
```

Specialized summarizers are selected by executable and arguments, not project
stack. Test results are quoted from the original output, **not summed again**:
some runners print both per-module footers and a final total.
Process status always follows the exit code, not the word "passed" in a log.

| Format | Supported commands/text output |
|---|---|
| `rust` | Cargo test/build/check/clippy: per-target results, errors/warnings, code locations, assertion excerpts |
| `python` | pytest, unittest, Ruff: test results, failed tests, assertions, lint locations |
| `javascript` | Jest, Vitest, Node TAP/test, tsc, ESLint, Prettier: test results, TS errors, lint locations |
| `go` | go test/build/vet: per-package results, failed tests, compiler errors and locations |
| `php` | PHPUnit, Pest, PHPStan: test results, failures, assertions and locations |
| `java` | Maven, Gradle: test/build results, compiler errors, failed tasks, exception excerpts |
| `dotnet` | dotnet test/build: test/build results, failed tests, errors/warnings and locations |
| `generic` | Diagnostic signals and final output lines for other tools/formats |

Unrecognized output uses generic fallback; it is not interpreted as zero errors
or zero tests. Parsers stream into bounded buffers, retain early diagnostics,
and omit repetitive progress. Summaries have line/character limits and identify
omitted excerpts; details remain in the log.
Specialized parsers target **default text reporters**, not every version,
message language, JSON/XML/JUnit format, custom reporter, or other toolchain.

For wrappers or custom scripts, choose a format explicitly:

```bash
node .agent-kit/tools/quiet.mjs --format python -- bash scripts/test-python.sh
node .agent-kit/tools/quiet.mjs --format rust -- cargo test --workspace
node .agent-kit/tools/quiet.mjs --format generic -- npm test
```

Place `--format` **before `--`**. Arguments after `--` are passed unchanged to
the program. An invalid format returns exit 2 before executing the program.
You can also select a format per gate step:

```json
{
  "name": "test via script",
  "command": "bash",
  "args": ["scripts/test-python.sh"],
  "format": "python"
}
```

Full output is streamed to `.agent-kit/logs/`; the process exit code is preserved.
Logs are not pruned automatically. Remove unneeded logs manually.
Logs may contain sensitive program output; review them before committing or sharing.

`quiet` preserves the caller's working directory; `gate` uses the project root
or the step's `cwd`. Run the examples above from the project root.
Paths/arguments with spaces work with normal terminal quoting.
On Windows, `.exe` programs and Node scripts can run directly; `.cmd`/`.bat`
shims such as npm require an explicit shell invocation or the underlying
executable/script. Automatic output wrapping is disabled on Windows;
manual commands remain available.

### Specifications

```bash
node .agent-kit/tools/spec.mjs --toc
node .agent-kit/tools/spec.mjs "Authentication"
node .agent-kit/tools/spec.mjs 2.1
node .agent-kit/tools/spec.mjs --grep "idempotency"
```

Supports Markdown ATX headings (`#` through `######`), ignoring headings inside
fenced code blocks. Section numbers match only headings beginning with that
number. Duplicate/ambiguous headings and oversized sections return exit 2.
`--grep` searches literal text (up to 40 matches), not regular expressions.
Override the source with `KIT_SPEC`. Non-Markdown documents, PDFs, and Word
files need another tool or a Markdown export; no domain-specific format is required.

### Claude hooks

- Bash: simple Cargo, npm/pnpm/yarn/bun, Go, pytest, Ruff, Python unittest/pytest,
  tsc/ESLint/Jest/Vitest/Prettier, Node test, PHPUnit/Pest/PHPStan, Maven/Gradle,
  and dotnet commands are wrapped with `quiet`.
- Commands with quoting, globs, expansion, pipes, redirects, chaining, environment
  assignments, or unknown syntax are **left unchanged**. Use `quiet --` manually.
- Read: large text files without a `limit` are rejected; search first and read
  small ranges. This saves context; it is not a sandbox or a universal file-access guard.
- `KIT_FILTER=off` disables output wrapping, for example when using RTK.
- `KIT_READ_GUARD=off` disables the read guard; `KIT_READ_MAX_LINES` changes its limit.
- Set variables through the environment or `env` in Claude settings.
- Verify `/hooks` after trusting the directory. The installer grants no automatic
  execution permissions. Hooks use current Claude's exec-form `command` + `args`.
- When disabling the kit, remove only handlers referring to
  `.claude/hooks/agent-kit/`; do not remove other user hooks.

## Cross-tool handoff

`.agent-kit/workflows/handoff.md` saves up to 40 lines in
`.agent-kit/state/handoff.md`; `resume.md` reads it back.
Use this shared file when switching tools without copying the entire conversation.
Logs and state are ignored by Git; **code, configuration, and instructions**
should normally be committed. The kit does not assume every tool supports `/clear`.

The English resume command is `/kit-resume` (previously `/kit-lanjut`).
Existing installations are not cleaned up automatically: review old generated
commands/workflows when upgrading. Customized files remain protected by the
installer's normal overwrite and backup rules.

## Standalone distribution

Everything the kit needs is in this directory. The installer has no `--profile`
option, dependencies on companion kits, or domain-specific rules.
Move or share this directory independently.
Installing into a project with existing domain rules does not remove them;
review instruction and hook compatibility before combining them.

## Layout and testing

```text
core/                            neutral template: AGENTS.md + .agent-kit/
core/.agent-kit/tools/summaries/  per-language parsers + streaming fallback
adapters/claude/hooks/            Claude-only hooks, no automatic permissions
install.mjs                      neutral installer + per-tool adapters
tests/                           installer, CLI, hook, and file-preservation tests
```

```bash
node --test tests/*.test.mjs
```

Local tests verify files/adapters, hook contracts, output fixtures for seven
languages, fallback, buffer limits, and exit codes. They do not test sign-in or
end-to-end operation inside Claude/Codex/Cursor/Copilot, or every toolchain.

Adapter format references:
[OpenCode rules](https://opencode.ai/docs/rules),
[OpenCode commands](https://opencode.ai/docs/commands),
[Codex AGENTS.md](https://developers.openai.com/codex/guides/agents-md/),
[Claude hooks](https://code.claude.com/docs/en/hooks),
[Cursor rules](https://cursor.com/docs/context/rules),
[Copilot instructions](https://docs.github.com/en/copilot/customizing-copilot/adding-repository-custom-instructions-for-github-copilot).

Output filtering and selective reading were inspired by
[RTK](https://github.com/rtk-ai/rtk), [snip](https://github.com/edouard-claude/snip),
[chop](https://github.com/agusrdz/chop), and [Serena](https://github.com/oraios/serena).
None of these tools is required to use this kit.
