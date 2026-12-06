# Quality gate

1. Check `.agent-kit/project.json` and the project's prerequisites.
2. Run `node .agent-kit/tools/gate.mjs` from the project root.
3. Report the exit code and summarize failed steps; do not infer a pass from empty output.
4. If the gate is not configured, say so. Do not invent test commands.
