export default {
  label: "Go / test, build, vet",
  summary: /^(?:ok\s+\S+|\?\s+\S+\s+\[no test files\]|FAIL(?:\s.*)?$|PASS$)/,
  diagnostic: /^(?:--- FAIL:|FAIL\s+\S+|panic:|fatal error:|# \S+|(?:\.\/)?\S+\.go:\d+(?::\d+)?:|\s+\S+_test\.go:\d+:|Error:)/,
  noise: /^(?:=== (?:RUN|PAUSE|CONT)|--- PASS:|go: downloading )/,
};
