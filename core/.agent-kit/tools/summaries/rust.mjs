export default {
  label: "Rust / Cargo",
  summary: /^(?:test result:|Running (?:unittests|tests\/)|Finished\b|warning: .* generated \d+ warnings?\b)/,
  diagnostic: /^(?:error(?:\[[^\]]+\])?:|warning(?:\[[^\]]+\])?:|---- .+ stdout ----|test .+ \.\.\. FAILED|thread .+ panicked)/,
  noise: /^(?:Compiling |Checking |Downloading |Downloaded |Fresh |stack backtrace:|\s*\d+: |\s*at \/rustc\/)/,
};
