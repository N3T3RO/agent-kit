export default {
  label: "Python / pytest, unittest, Ruff",
  summary: /^(?:=+ .* \b(?:passed|failed|errors?|skipped|deselected|warnings?)\b.*=+|\d+ (?:passed|failed|errors?|skipped)\b.*\bin [\d.]+s|Ran \d+ tests? in |OK(?: \(skipped=\d+\))?$|FAILED \(|Found \d+ errors?\b|All checks passed!|\d+ errors? fixed\b)/,
  diagnostic: /^(?:FAILED \S+|ERROR (?:at |collecting |test)|(?:FAIL|ERROR): |_{3,} .+ _{3,}|E\s+|[^\s].*\.py:\d+(?::\d+)?: (?:[A-Z]\d+|in )|(?:[\w.]+Error|Exception):)/,
  noise: /^(?:collecting \.\.\.|collected \d+ items|platform .+ -- Python |cachedir:|rootdir:|plugins:|={3,} test session starts)/,
};
