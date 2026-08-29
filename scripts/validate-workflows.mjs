#!/usr/bin/env node
// Validates every n8n workflow JSON file in the catalog.
// Checks that each file is parseable JSON and has the minimal shape n8n expects
// (an object with a `nodes` array). Prints a summary and exits non-zero on any error.

import { readFile, readdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const targetDirs = ["batch-1", "batch-2"];

async function listJsonFiles(dir) {
  const abs = join(repoRoot, dir);
  let entries = [];
  try {
    entries = await readdir(abs, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".json"))
    .map((e) => join(dir, e.name));
}

function validateWorkflow(data) {
  const problems = [];
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    problems.push("top-level value is not a JSON object");
    return problems;
  }
  if (!Array.isArray(data.nodes)) {
    problems.push("missing `nodes` array");
  } else {
    data.nodes.forEach((node, i) => {
      if (node === null || typeof node !== "object") {
        problems.push(`node[${i}] is not an object`);
        return;
      }
      if (typeof node.type !== "string" || node.type.length === 0) {
        problems.push(`node[${i}] missing string \`type\``);
      }
    });
  }
  if ("connections" in data && (typeof data.connections !== "object" || data.connections === null || Array.isArray(data.connections))) {
    problems.push("`connections` is present but not an object");
  }
  return problems;
}

async function main() {
  let files = [];
  for (const dir of targetDirs) {
    files = files.concat(await listJsonFiles(dir));
  }

  if (files.length === 0) {
    console.error("No workflow JSON files found in", targetDirs.join(", "));
    process.exit(1);
  }

  let ok = 0;
  const failures = [];

  for (const rel of files) {
    let raw;
    try {
      raw = await readFile(join(repoRoot, rel), "utf8");
    } catch (err) {
      failures.push({ file: rel, problems: [`could not read file: ${err.message}`] });
      continue;
    }

    let data;
    try {
      data = JSON.parse(raw);
    } catch (err) {
      failures.push({ file: rel, problems: [`invalid JSON: ${err.message}`] });
      continue;
    }

    const problems = validateWorkflow(data);
    if (problems.length > 0) {
      failures.push({ file: rel, problems });
    } else {
      ok += 1;
    }
  }

  console.log(`Scanned ${files.length} workflow file(s).`);
  console.log(`  Valid:   ${ok}`);
  console.log(`  Invalid: ${failures.length}`);

  if (failures.length > 0) {
    console.error("\nProblems found:");
    for (const { file, problems } of failures.slice(0, 50)) {
      console.error(`  - ${file}`);
      for (const p of problems) console.error(`      * ${p}`);
    }
    if (failures.length > 50) {
      console.error(`  ...and ${failures.length - 50} more.`);
    }
    process.exit(1);
  }

  console.log("\nAll workflow files are valid.");
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
