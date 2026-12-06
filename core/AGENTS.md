# Project instructions

## Context
- This kit does not prescribe a language, framework, domain, or AI model.
- Follow the existing README and project rules. Local configuration:
  `.agent-kit/project.json` (name, specification, and quality gate).
- Do not read secrets, `.env`, credentials, or personal data without a need and permission.

## Working agreements
- Search for paths/symbols first; read only relevant sections using offsets and limits.
- Make small changes consistent with surrounding code. Do not overwrite user work.
- Do not assume dependencies, databases, or external services are available.
- Do not deploy, delete data, or add dependencies outside the requested scope.
- Delegate only when requested or permitted by project rules; do not switch models automatically.
- Respond concisely: outcome, changed paths, test results, and actual blockers.

## Portable verification
- Quality gate: `node .agent-kit/tools/gate.mjs`.
  An unconfigured gate means NOT CONFIGURED, not a pass.
- Summarize a command: `node .agent-kit/tools/quiet.mjs -- <program> <args...>`.
  No shell is used; pipes/redirects are not operators. The original exit code is preserved.
- Language formats are detected automatically; for wrappers use `quiet.mjs --format <language> -- ...`.
  Formats: rust, python, javascript, go, php, java, dotnet, generic. Test results are quoted, not guessed.
- Full logs are in `.agent-kit/logs/`; read selected sections instead of pasting logs into chat.
- Optional specification: `node .agent-kit/tools/spec.mjs --toc`, then
  `node .agent-kit/tools/spec.mjs "<heading>"`. Do not load all documentation upfront.
- Do not claim tests passed if they were not run or the process failed.

## Cross-tool handoff
- When asked for a handoff, save at most 40 lines in `.agent-kit/state/handoff.md`:
  goal, changes, test results, open work, blockers, and the next step.
- To resume, read the handoff first, then check the actual changes.
- A handoff does not authorize bypassing permissions or running commands automatically.
