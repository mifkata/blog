import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "scripts",
  "new.mjs",
);
const path = "src/content/notes/2026-11-02-a-note.mdx";
const valid = ["--title", "A Note", "--date", "2026-11-02"];

function repo() {
  const root = mkdtempSync(join(tmpdir(), "note-new-"));
  spawnSync("git", ["init", "-q"], { cwd: root });
  return root;
}

const run = (root, args, input) =>
  spawnSync("node", [script, ...args], { cwd: root, encoding: "utf8", input });

test("writes an untagged draft with the placeholder body", () => {
  const root = repo();
  const result = run(root, valid);
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output.path, path);
  assert.match(output.url, /\/notes\/#2026-11-02-a-note$/);
  const mdx = readFileSync(join(root, path), "utf8");
  assert.match(mdx, /^title: "A Note"$/m);
  assert.match(mdx, /^date: 2026-11-02$/m);
  assert.match(mdx, /^tags: \[\]$/m);
  assert.match(mdx, /^draft: true$/m);
  assert.match(mdx, /^TODO: write the note\.$/m);
});

test("writes tags once each", () => {
  const root = repo();
  run(root, [...valid, "--tag", "book-review", "--tag", "ai", "--tag", "ai"]);
  assert.match(
    readFileSync(join(root, path), "utf8"),
    /^tags: \[book-review, ai\]$/m,
  );
});

test("keeps a supplied body verbatim", () => {
  const root = repo();
  const body = "My **own** words, $& and {{kept}}.\n";
  run(root, [...valid, "--body-file", "-"], body);
  assert.match(
    readFileSync(join(root, path), "utf8"),
    /^My \*\*own\*\* words, \$& and {{kept}}\.$/m,
  );
});

test("dry run writes nothing", () => {
  const root = repo();
  assert.equal(
    JSON.parse(run(root, [...valid, "--dry-run"]).stdout).action,
    "plan",
  );
  assert.equal(existsSync(join(root, path)), false);
});

test("never overwrites a note", () => {
  const root = repo();
  run(root, valid);
  writeFileSync(join(root, path), "mine");
  assert.equal(run(root, valid).status, 1);
  assert.equal(readFileSync(join(root, path), "utf8"), "mine");
});

test("rejects bad input as usage errors", () => {
  const root = repo();
  assert.equal(run(root, []).status, 2);
  assert.equal(run(root, ["--title", "!!!"]).status, 2);
  assert.equal(run(root, ["--title", "x", "--date", "2026-02-30"]).status, 2);
});

function fakePnpm(output) {
  const bin = mkdtempSync(join(tmpdir(), "note-new-bin-"));
  writeFileSync(join(bin, "pnpm"), `#!/bin/sh\necho '${output}'\n`, {
    mode: 0o755,
  });
  return { ...process.env, PATH: `${bin}:${process.env.PATH}` };
}

const runEnv = (root, args, env) =>
  spawnSync("node", [script, ...args], { cwd: root, encoding: "utf8", env });

test("rejects an unknown option with usage", () => {
  const result = run(repo(), [...valid, "--nope"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /usage: new\.mjs/);
});

test("fails on an unreadable body file", () => {
  const root = repo();
  const result = run(root, [
    ...valid,
    "--body-file",
    join(root, "missing.txt"),
  ]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot read body/);
  assert.equal(existsSync(join(root, path)), false);
});

test("empty body falls back to the placeholder", () => {
  const root = repo();
  run(root, [...valid, "--body-file", "-"], "\n\n");
  assert.match(
    readFileSync(join(root, path), "utf8"),
    /^TODO: write the note\.$/m,
  );
});

test("defaults the date to the current UTC day", () => {
  const root = repo();
  const output = JSON.parse(
    run(root, ["--title", "A Note", "--dry-run"]).stdout,
  );
  assert.equal(output.date, new Date().toISOString().slice(0, 10));
});

test("rejects a malformed date", () => {
  assert.equal(run(repo(), ["--title", "x", "--date", "2026/11/02"]).status, 2);
});

test("uses the running dev server origin", () => {
  const env = fakePnpm("Astro dev server running at http://localhost:4999/");
  const output = JSON.parse(
    runEnv(repo(), [...valid, "--dry-run"], env).stdout,
  );
  assert.equal(output.url, "http://localhost:4999/notes/#2026-11-02-a-note");
});

test("falls back to the default origin when no server is reported", () => {
  const output = JSON.parse(
    runEnv(repo(), [...valid, "--dry-run"], fakePnpm("not running")).stdout,
  );
  assert.equal(output.url, "http://localhost:4321/notes/#2026-11-02-a-note");
});
