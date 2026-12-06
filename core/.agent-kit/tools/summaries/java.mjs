export default {
  label: "Java / Maven, Gradle",
  summary: /^(?:(?:\[INFO\] |\[ERROR\] )?(?:Tests run:|BUILD SUCCESS|BUILD FAILURE|Total time:)|BUILD (?:SUCCESSFUL|FAILED)|\d+ tests? completed\b|\d+ actionable tasks?:)/,
  diagnostic: /^(?:\[ERROR\] |(?:\[WARNING\] )?.+\.java:(?:\[\d+,\d+\]|\d+:)|> Task .* FAILED|.+ > .+ FAILED|FAILURE: Build failed|\* What went wrong:|Execution failed for task |Caused by:|Exception in thread )/,
  noise: /^(?:\[INFO\] (?:Downloading|Downloaded|Scanning for projects|Building )|> Task .* (?:UP-TO-DATE|NO-SOURCE)|Download https?:)/,
};
