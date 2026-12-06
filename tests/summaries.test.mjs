import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSummarizer, detectFormat, formats } from "../core/.agent-kit/tools/summaries/index.mjs";
import { validateConfig } from "../core/.agent-kit/tools/config.mjs";

const summarize = (format, input, code = 1) => {
  const summarizer = createSummarizer("custom", [], format);
  for (const line of input.split("\n")) summarizer.push(line);
  return summarizer.finish(code).join("\n");
};
const cases = [
  ["rust", "cargo", ["test"], /test result: FAILED\. 2 passed; 1 failed/, /src\/lib\.rs:42:5/, /Compiling demo/],
  ["python", "python3", ["-m", "pytest"], /1 failed, 2 passed in 0\.05s/, /E\s+assert 200 == 400/, /rootdir:/],
  ["javascript", "pnpm", ["test"], /Tests\s+1 failed \| 2 passed/, /src\/api\.test\.ts:42:19/, /RUN v2/],
  ["go", "go", ["test", "./..."], /ok\s+example.com\/demo\/model/, /api_test.go:42: got 200, want 400/, /=== RUN/],
  ["php", "vendor/bin/phpunit", [], /Tests: 3, Assertions: 3, Failures: 1/, /ApiTest.php:42/, /PHPUnit 11/],
  ["java", "./mvnw", ["test"], /Tests run: 3, Failures: 1/, /ApiTest.java:42/, /Scanning for projects/],
  ["dotnet", "dotnet", ["test"], /Failed!.*Failed:\s+1, Passed:\s+2/, /ApiTests.cs:line 42/, /Determining projects/],
];

for (const [format, command, args, footer, detail, noise] of cases) {
  test(`${format}: detection, original results, failure locations, and noise removal`, () => {
    const input = readFileSync(new URL(`fixtures/output/${format}.txt`, import.meta.url), "utf8");
    assert.equal(detectFormat(command, args), format);
    const output = summarize(format, input);
    assert.match(output, new RegExp(`format: ${format}`));
    assert.match(output, footer);
    assert.match(output, detail);
    assert.doesNotMatch(output, noise);
    assert.doesNotMatch(output, /generic fallback/);
  });
}

test("detect command paths, Windows executables, and Python modules; opaque wrappers stay generic", () => {
  for (const [command, args, expected] of [
    ["/opt/bin/cargo", ["clippy"], "rust"],
    ["C:\\Program Files\\dotnet\\dotnet.exe", ["test"], "dotnet"],
    ["C:\\tools\\npm.cmd", ["test"], "javascript"],
    ["/venv/bin/python3.12", ["-m", "unittest"], "python"],
    ["ruff", ["check", "."], "python"],
    ["npx", ["vitest", "run"], "javascript"],
    ["node", ["--test", "tests/api.test.js"], "javascript"],
    ["php", ["vendor/bin/phpunit"], "php"],
    ["php", ["artisan", "test"], "php"],
    ["./gradlew", ["test"], "java"],
    ["bash", ["scripts/test.sh"], "generic"],
    ["python3", ["custom.py"], "generic"],
    ["node", ["scripts/test.js"], "generic"],
    ["echo", ["pytest"], "generic"],
  ]) assert.equal(detectFormat(command, args), expected, `${command} ${args}`);
});

test("unknown formats are rejected and generic can be forced", () => {
  assert.throws(() => createSummarizer("node", [], "unknown"), /unknown format/);
  const parser = createSummarizer("cargo", ["test"], "generic");
  parser.push("unusual reporter output");
  assert.deepEqual(parser.finish(0), ["format: generic", "unusual reporter output"]);
});

test("unrecognized output always falls back; failed exits never become invented zero-test results", () => {
  for (const format of formats.filter((name) => !["auto", "generic"].includes(name))) {
    const output = summarize(format, "custom reporter v1\nprocess stopped unexpectedly");
    assert.match(output, /unrecognized output; generic fallback/);
    assert.match(output, /process stopped unexpectedly/);
    assert.doesNotMatch(output, /0 (?:passed|failed|tests)/);
  }
});

test("identical Rust footers across targets are neither summed nor deduplicated", () => {
  const footer = "test result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s";
  const output = summarize("rust", `Running unittests src/lib.rs\n${footer}\nRunning unittests src/main.rs\n${footer}`, 0);
  assert.equal(output.split(footer).length - 1, 2);
  assert.match(output, /src\/lib.rs/);
  assert.match(output, /src\/main.rs/);
  assert.doesNotMatch(output, /6 passed/);
});

test("successful footers do not hide subsequent process failures", () => {
  const output = summarize("python", "Ran 3 tests in 0.1s\nOK\npost-test uploader aborted");
  assert.match(output, /Ran 3 tests/);
  assert.match(output, /final output from failed process:/);
  assert.match(output, /post-test uploader aborted/);
});

test("successful output in seven languages is summarized without inventing test counts", () => {
  for (const [format, noise, footer] of [
    ["rust", "   Compiling dependency v1.0.0", "test result: ok. 3 passed; 0 failed; 0 ignored"],
    ["python", "collecting ...", "========================= 3 passed in 0.05s ==========================="],
    ["javascript", " ✓ src/works.test.ts (1 test) 1ms", "Tests  3 passed (3)"],
    ["go", "=== RUN   TestHappy", "ok  example.com/demo/api 0.005s"],
    ["php", ".............", "OK (3 tests, 3 assertions)"],
    ["java", "[INFO] Downloading from central: https://example.invalid/artifact", "[INFO] BUILD SUCCESS"],
    ["dotnet", "Determining projects to restore...", "Passed! - Failed: 0, Passed: 3, Skipped: 0, Total: 3"],
  ]) {
    const input = Array(1000).fill(noise).join("\n") + "\n" + footer;
    const output = summarize(format, input, 0);
    assert.ok(output.includes(footer), format);
    assert.ok(output.length < input.length / 10, `${format}: ${output.length}/${input.length}`);
    assert.doesNotMatch(output, /generic fallback|process failed/);
  }
});

test("unsupported JSON reporters use generic fallback", () => {
  const input = '{"Time":"2026-01-01T00:00:00Z","Action":"pass","Package":"example.com/demo"}';
  const output = summarize("go", input, 0);
  assert.match(output, /generic fallback/);
  assert.ok(output.includes(input));
});

test("early diagnostics survive thousands of progress lines with bounded buffers", () => {
  const parser = createSummarizer("cargo", ["test"]);
  parser.push("error[E0308]: mismatched types");
  parser.push(" --> src/first.rs:10:2");
  parser.push("expected u32, found String");
  for (let i = 0; i < 20000; i++) parser.push(`test tests::works_${i} ... ok`);
  parser.push("test result: ok. 20000 passed; 0 failed; 0 ignored");
  const output = parser.finish(1).join("\n");
  assert.match(output, /error\[E0308\]/);
  assert.match(output, /src\/first.rs:10:2/);
  assert.match(output, /expected u32, found String/);
  assert.ok(output.length < 8000, output.length);
});

test("excess diagnostics/footers are marked as omitted rather than treated as totals", () => {
  const parser = createSummarizer("cargo", ["test"]);
  for (let i = 0; i < 1000; i++) {
    parser.push(`error[E0308]: problem ${i}`);
    parser.push(`test result: FAILED. ${i} passed; 1 failed`);
  }
  const output = parser.finish(1).join("\n");
  assert.match(output, /earlier result lines omitted/);
  assert.match(output, /additional diagnostics/);
  assert.ok(output.length < 12000, output.length);
});

test("ESLint, TypeScript, Jest, TAP, unittest, Ruff, and Gradle have specialized patterns", () => {
  for (const [format, input, expected] of [
    ["javascript", "/work/src/api.ts\n  42:9  error  Unexpected any  @typescript-eslint/no-explicit-any\n✖ 1 problem (1 error, 0 warnings)", /\/work\/src\/api.ts/],
    ["javascript", "src/api.ts(42,9): error TS2322: Type 'number' is not assignable to type 'string'.", /TS2322/],
    ["javascript", "Test Suites: 1 failed, 2 passed, 3 total\nTests: 1 failed, 8 passed, 9 total", /8 passed/],
    ["javascript", "not ok 1 - rejects empty\n  location: '/work/api.test.js:42:1'\n# tests 3\n# pass 2\n# fail 1", /api.test.js:42:1/],
    ["python", "FAIL: test_empty (tests.ApiTest)\nAssertionError: 200 != 400\nRan 3 tests in 0.005s\nFAILED (failures=1)", /failures=1/],
    ["python", "api.py:42:5: F821 Undefined name `response`\nFound 1 error.", /F821/],
    ["java", "> Task :test FAILED\nApiTest > rejectsEmpty FAILED\n    org.opentest4j.AssertionFailedError at ApiTest.java:42\n3 tests completed, 1 failed\nBUILD FAILED in 2s", /ApiTest.java:42/],
  ]) {
    const output = summarize(format, input);
    assert.doesNotMatch(output, /generic fallback/, input);
    assert.match(output, expected);
  }
});

test("ANSI escapes are removed and stdout/stderr contexts remain separate", () => {
  const parser = createSummarizer("tsc", []);
  parser.push("/work/real.ts", "stderr");
  parser.push("/work/unrelated.ts", "stdout");
  parser.push("\x1b[31m  42:9  error  Bad type\x1b[0m", "stderr");
  const output = parser.finish(0).join("\n");
  assert.match(output, /\/work\/real.ts/);
  assert.doesNotMatch(output, /\/work\/unrelated.ts/);
  assert.doesNotMatch(output, /\x1b/);
});

test("gate accepts optional formats and rejects invalid formats", () => {
  const config = { name: "", spec: null, readMaxLines: 400, gate: [] };
  for (const format of formats) {
    assert.doesNotThrow(() => validateConfig({
      ...config, gate: [{ name: "test", command: "custom", args: [], format }],
    }));
  }
  for (const format of ["ruby", null, 1, {}]) {
    assert.throws(() => validateConfig({
      ...config, gate: [{ name: "test", command: "custom", args: [], format }],
    }), /format/);
  }
});
