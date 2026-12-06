#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadConfig, root } from "./config.mjs";

try {
  const [query, pattern] = process.argv.slice(2);
  if (!query || query === "--help") {
    console.log('usage: spec.mjs --toc | "<heading or section number>" | --grep "<literal text>"');
  } else {
    const config = loadConfig();
    const source = process.env.KIT_SPEC || config.spec;
    if (!source) throw new Error("set spec in .agent-kit/project.json or KIT_SPEC");
    const lines = readFileSync(resolve(root, source), "utf8").split(/\r?\n/);
    const sections = [];
    let fence = null;
    lines.forEach((text, start) => {
      const marker = text.match(/^ {0,3}(`{3,}|~{3,})/);
      if (marker) {
        if (!fence) fence = marker[1];
        else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
        return;
      }
      if (fence) return;
      const heading = text.match(/^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/);
      if (heading) sections.push({ title: heading[2], level: heading[1].length, start });
    });
    sections.forEach((section, index) => {
      section.end = sections.slice(index + 1).find((next) => next.level <= section.level)?.start ?? lines.length;
    });
    if (query === "--toc") {
      if (!sections.length) throw new Error("no Markdown ATX headings (#) found; use --grep");
      for (const section of sections) console.log(`${section.start + 1}: ${"#".repeat(section.level)} ${section.title}`);
    } else if (query === "--grep") {
      if (!pattern) throw new Error("--grep requires literal text");
      const hits = lines.flatMap((text, index) =>
        text.toLowerCase().includes(pattern.toLowerCase()) ? [`${index + 1}: ${text.slice(0, 1000)}`] : []);
      console.log(hits.slice(0, 40).join("\n") || "no matches");
      if (hits.length > 40) console.log(`… ${hits.length - 40} more matches; narrow your search`);
    } else {
      const matches = sections.filter((section) => section.title.toLowerCase() === query.toLowerCase() ||
        section.title.match(/^(\d+(?:\.\d+)*)(?:[.)]?\s|$)/)?.[1] === query);
      if (matches.length !== 1) throw new Error(`section not found or ambiguous: ${query}; see --toc`);
      const section = matches[0];
      const body = lines.slice(section.start, section.end).join("\n");
      if (section.end - section.start > config.readMaxLines || body.length > 24000) {
        throw new Error(`section too large (lines ${section.start + 1}-${section.end}); select a subsection or read a range`);
      }
      console.log(`# lines ${section.start + 1}-${section.end}\n${body}`);
    }
  }
} catch (error) {
  console.error(`spec: ${error.message}`);
  process.exitCode = 2;
}
