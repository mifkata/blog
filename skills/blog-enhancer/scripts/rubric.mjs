#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const USAGE = `usage: node rubric.mjs show <decision> [--project <dir>] [--defaults <dir>]   JSON {source, rubric}; no rubric → exit 1
       node rubric.mjs score <decision> <scores.json|-> [--project <dir>] [--defaults <dir>]   JSON: total, pass, band of one subject or each option
       node rubric.mjs check <rubric.json> …   validates rubric files; JSON {ok, errors}
<decision>: kebab-case; rubric <project>/<decision>.json (default docs/rubrics), else <defaults>/<decision>.json (default ../assets/rubrics beside this script)
scores: {<criterion>: 0-5, …} one subject | {options: [{option, scores: {<criterion>: 0-5}}]}; every criterion, integers 0-5
total = Σ weight·score/5 (0-100, one decimal); pass = total ≥ threshold and every floored criterion at or above its floor
band = the last band whose min ≤ total; below_floor = criteria under their floor; short = criteria scored under 3
one subject: {rubric, version, source, scores, total, threshold, pass, below_floor, short, band}
options: {rubric, version, source, threshold, options: [{option, scores, total, pass, below_floor, short, band}], rank, top}
  rank = option names by total, highest first, a tie → the first listed; top = the first passing option in rank, else null
rubric: {id, version, decision, threshold 0-100, criteria: [{key, weight, anchors {0-5}, floor?}], bands?: [{name, min}]}
  weights sum to 100, keys unique, bands ascending from 0
run at the project root; exit 0 ok; 1 no rubric, invalid rubric or check failure; 2 usage or invalid scores`;
const here = dirname(fileURLToPath(import.meta.url));
const out = (value) => console.log(JSON.stringify(value, null, 2));
const fail = (msg, code = 2) => {
  process.stderr.write(`${msg}\n`);
  process.exit(code);
};

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(name);
  if (i < 0) return fallback;
  const v = argv[i + 1];
  argv.splice(i, 2);
  return v ?? fail(USAGE);
};
const projectDir = opt("--project", "docs/rubrics");
const defaultsDir = opt("--defaults", join(here, "..", "assets", "rubrics"));
const [cmd, ...args] = argv;

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path === "-" ? 0 : path, "utf8"));
  } catch {
    return undefined;
  }
}

function errorsOf(r) {
  const e = [];
  if (!r || typeof r !== "object") return ["not a JSON object"];
  for (const k of ["id", "decision"])
    if (typeof r[k] !== "string" || !r[k])
      e.push(`${k} must be a non-empty string`);
  if (!Number.isInteger(r.version) || r.version < 1)
    e.push("version must be an integer ≥ 1");
  if (typeof r.threshold !== "number" || r.threshold < 0 || r.threshold > 100)
    e.push("threshold must be 0-100");
  if (!Array.isArray(r.criteria) || !r.criteria.length)
    return [...e, "criteria must be a non-empty list"];
  const keys = new Set();
  let sum = 0;
  for (const c of r.criteria) {
    if (typeof c?.key !== "string" || !c.key) {
      e.push("criterion key must be a non-empty string");
      continue;
    }
    if (keys.has(c.key)) e.push(`duplicate criterion ${c.key}`);
    keys.add(c.key);
    if (typeof c.weight !== "number" || c.weight <= 0)
      e.push(`${c.key}: weight must be > 0`);
    else sum += c.weight;
    const anchors = c.anchors ?? {};
    for (let s = 0; s <= 5; s += 1)
      if (typeof anchors[s] !== "string" || !anchors[s])
        e.push(`${c.key}: anchor ${s} missing`);
    if (
      c.floor !== undefined &&
      !(Number.isInteger(c.floor) && c.floor >= 0 && c.floor <= 5)
    )
      e.push(`${c.key}: floor must be 0-5`);
  }
  if (Math.abs(sum - 100) > 1e-9) e.push(`weights sum to ${sum}, not 100`);
  if (r.bands !== undefined) {
    if (!Array.isArray(r.bands) || !r.bands.length)
      e.push("bands must be a non-empty list");
    else {
      if (r.bands[0]?.min !== 0) e.push("the first band must start at min 0");
      r.bands.forEach((b, i) => {
        if (typeof b?.name !== "string" || !b.name)
          e.push(`band ${i}: name missing`);
        if (typeof b?.min !== "number" || (i && b.min <= r.bands[i - 1].min))
          e.push(`band ${i}: min must ascend`);
      });
    }
  }
  return e;
}

function load(decision) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(decision ?? "")) fail(USAGE);
  for (const path of [
    resolve(projectDir, `${decision}.json`),
    resolve(defaultsDir, `${decision}.json`),
  ]) {
    if (!existsSync(path)) continue;
    const rubric = readJson(path);
    const errors = errorsOf(rubric);
    if (errors.length) {
      out({ source: path, ok: false, errors });
      process.exit(1);
    }
    return { source: path, rubric };
  }
  out({ decision, source: null, rubric: null });
  process.exit(1);
}

function scoreOne(rubric, scores, label) {
  if (!scores || typeof scores !== "object" || Array.isArray(scores))
    fail(`${label}: scores must be an object`);
  const keys = rubric.criteria.map((c) => c.key);
  const extra = Object.keys(scores).filter((k) => !keys.includes(k));
  if (extra.length) fail(`${label}: unknown criteria ${extra.join(", ")}`);
  let total = 0;
  const below = [];
  for (const c of rubric.criteria) {
    const s = scores[c.key];
    if (!Number.isInteger(s) || s < 0 || s > 5)
      fail(`${label}: ${c.key} must be an integer 0-5`);
    total += (c.weight * s) / 5;
    if (c.floor !== undefined && s < c.floor) below.push(c.key);
  }
  total = Math.round(total * 10) / 10;
  const band = rubric.bands
    ? rubric.bands.filter((b) => b.min <= total).pop().name
    : null;
  const short = rubric.criteria
    .filter((c) => scores[c.key] < 3)
    .map((c) => c.key);
  return {
    scores: Object.fromEntries(keys.map((k) => [k, scores[k]])),
    total,
    pass: total >= rubric.threshold && !below.length,
    below_floor: below,
    short,
    band,
  };
}

if (cmd === "show" && args.length === 1) {
  out(load(args[0]));
} else if (cmd === "score" && args.length === 2) {
  const { source, rubric } = load(args[0]);
  const input = readJson(args[1]);
  if (input === undefined) fail(`scores are not JSON: ${args[1]}`);
  const head = { rubric: rubric.id, version: rubric.version, source };
  if (Array.isArray(input?.options)) {
    if (!input.options.length) fail("options must be a non-empty list");
    const options = input.options.map((o, i) => {
      if (typeof o?.option !== "string" || !o.option)
        fail(`option ${i}: option name missing`);
      return { option: o.option, ...scoreOne(rubric, o.scores, o.option) };
    });
    const rank = options
      .map((o, i) => [o, i])
      .sort(([a, i], [b, j]) => b.total - a.total || i - j)
      .map(([o]) => o);
    const top = rank.find((o) => o.pass);
    out({
      ...head,
      threshold: rubric.threshold,
      options,
      rank: rank.map((o) => o.option),
      top: top ? top.option : null,
    });
  } else {
    out({
      ...head,
      ...scoreOne(rubric, input, "scores"),
      threshold: rubric.threshold,
    });
  }
} else if (cmd === "check" && args.length) {
  const errors = args.flatMap((path) => {
    const r = readJson(path);
    return (r === undefined ? ["not JSON"] : errorsOf(r)).map(
      (e) => `${path}: ${e}`,
    );
  });
  out({ ok: !errors.length, errors });
  if (errors.length) process.exit(1);
} else fail(USAGE);
