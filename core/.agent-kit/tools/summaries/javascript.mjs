export default {
  label: "JavaScript/TypeScript / Jest, Vitest, TAP, tsc, ESLint",
  summary: /^(?:Test Suites:|Tests:|Snapshots:|Time:|Test Files\s|Tests\s+|Duration\s+|# (?:tests|pass|fail|cancelled|skipped|todo|duration_ms)\b|ℹ (?:tests|pass|fail|cancelled|skipped|todo|duration_ms)\b|✖ \d+ problems?\b|Found \d+ errors?\b|All matched files use Prettier code style!)/,
  diagnostic: /^(?:FAIL\s|❯ .+ \(\d+ tests?|[×✗✖]\s|not ok \d+|● |(?:[\w.]+Error|Exception):|.*error TS\d+:|\s*\d+:\d+\s+(?:error|warning)\s|\[warn\]|\[error\])/,
  noise: /^(?:PASS\s|✓\s|✔\s|ok \d+|> .+|RUN v[\d.]|watching for file changes)/,
};
