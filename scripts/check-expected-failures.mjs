// Runs jest and compares the failures with .config/expected-failures.json.
// Extra arguments go to jest (a path pattern, -t, ...). Entries are only checked for the suites that ran.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const listPath = path.join(root, ".config", "expected-failures.json");
const CLASSES = new Set(["a", "b", "c"]);

const expected = JSON.parse(readFileSync(listPath, "utf8"));
const keyOf = (file, test) => `${file}\n${test}`;
const expectedByKey = new Map();
const problems = [];
for (const entry of expected) {
  const { file, test, class: cls, reason } = entry;
  if (!file || !test || !reason || !CLASSES.has(cls)) {
    problems.push(
      `Malformed entry in expected-failures.json: ${JSON.stringify(entry)}`,
    );
    continue;
  }
  const key = keyOf(file, test);
  if (expectedByKey.has(key))
    problems.push(`Duplicate entry: ${file} › ${test}`);
  expectedByKey.set(key, entry);
}

const dir = mkdtempSync(path.join(tmpdir(), "expected-failures-"));
const outputFile = path.join(dir, "jest.json");
const jestBin = path.join(
  path.dirname(createRequire(import.meta.url).resolve("jest/package.json")),
  "bin",
  "jest.js",
);
spawnSync(
  process.execPath,
  [jestBin, "--json", `--outputFile=${outputFile}`, ...process.argv.slice(2)],
  { cwd: root, stdio: ["ignore", "inherit", "inherit"] },
);

let results;
try {
  results = JSON.parse(readFileSync(outputFile, "utf8"));
} catch {
  console.error("\njest did not write a result file; see its output above.");
  process.exit(1);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

const seen = new Set();
const ranFiles = new Set();
const unexpected = [];
const fixed = [];
const broken = [];
const unchecked = new Set();
for (const suite of results.testResults) {
  const file = path.relative(root, suite.name).split(path.sep).join("/");
  ranFiles.add(file);
  if (suite.assertionResults.length === 0 && suite.status === "failed") {
    broken.push(`${file}: ${suite.message.split("\n")[0]}`);
  }
  for (const test of suite.assertionResults) {
    const key = keyOf(file, test.fullName);
    if (test.status === "failed") {
      seen.add(key);
      if (!expectedByKey.has(key))
        unexpected.push(`${file} › ${test.fullName}`);
    } else if (expectedByKey.has(key)) {
      seen.add(key);
      if (test.status === "passed") fixed.push(`${file} › ${test.fullName}`);
      else unchecked.add(key); // skipped/pending, e.g. filtered out by -t
    }
  }
}
for (const [key, entry] of expectedByKey) {
  if (ranFiles.has(entry.file) && !seen.has(key)) {
    problems.push(
      `Listed test no longer exists (renamed or removed?): ${entry.file} › ${entry.test}`,
    );
  }
}

const section = (title, lines) => {
  if (lines.length === 0) return;
  console.error(`\n${title}`);
  for (const line of lines) console.error(`  - ${line}`);
};
section("Suites that failed to run:", broken);
section(
  "Unexpected failures (fix them, or add them to .config/expected-failures.json with a class and reason):",
  unexpected,
);
section(
  "Listed tests that now pass (remove their entries from .config/expected-failures.json):",
  fixed,
);
section("Problems with the list:", problems);

if (broken.length || unexpected.length || fixed.length || problems.length) {
  console.error(
    "\nThe jest run does not match .config/expected-failures.json.",
  );
  process.exit(1);
}
const checked = [...expectedByKey.values()].filter(
  (entry) =>
    ranFiles.has(entry.file) && !unchecked.has(keyOf(entry.file, entry.test)),
).length;
console.log(
  `\nAs expected: ${checked} listed tests fail, everything else passes.` +
    (unchecked.size
      ? ` (${unchecked.size} listed tests were skipped or filtered out and not checked.)`
      : ""),
);
