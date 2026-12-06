export default {
  label: "PHP / PHPUnit, Pest, PHPStan",
  summary: /^(?:OK \(\d+ tests?, \d+ assertions?\)|Tests:|Tests:\s*\d+|Assertions:|Time:.*Memory:|FAILURES!|ERRORS!|OK, but .+|Tests:\s+|\[OK\] No errors|\[ERROR\] Found \d+ errors?)/,
  diagnostic: /^(?:\d+\) .+|FAIL\s|FAILED\s|PHP (?:Fatal error|Warning|Parse error):|(?:[\w\\]+Exception|[\w\\]+Error):|\S+\.php:\d+|\s*\d+\s+.+(?:error|Error)|[-─]{5,})/,
  noise: /^(?:PHPUnit \d|Runtime:|Configuration:|\.{3,})/,
};
