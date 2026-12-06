export default {
  label: ".NET / dotnet test, build",
  summary: /^(?:Passed!|Failed!|Test Run (?:Successful|Failed)|Total tests:|Passed:\s+\d+|Failed:\s+\d+|Skipped:\s+\d+|Build (?:succeeded|FAILED)\.|\d+ Warning\(s\)|\d+ Error\(s\)|Time Elapsed )/,
  diagnostic: /^(?:Failed .+|Error Message:|Stack Trace:|.*: (?:error|warning) [A-Z]+\d+:|\[xUnit\.net .*\]\s+.*\[FAIL\]|Microsoft\..*Exception:)/,
  noise: /^(?:Determining projects to restore|Restored |All projects are up-to-date for restore|Starting test execution|A total of \d+ test files matched)/,
};
