#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const USAGE = `usage: node query.mjs <file> [<path>] [--where <key><op><value>]… [--any] [--icase] [--sort [-]<key>] [--limit <n>]
         [--fields <a,b,…>] [--keys] [--count] [--all]   read-only query of a JSON index or register; run from the repo root
<file> alone, no option → its shape (each top-level key: type, size), never data; --all → the whole document; <path> → its value
<path>: dot-separated keys (array items by index: deployables.0.path)
--where: on an array, the items whose <key> (dot path inside the item) passes; on an object, its object values
  <op>: = != exact (* ? wildcards) · ~= contains · < > <= >= numbers, else text (ISO dates order)
  a list value passes when any element does (!=: none equals); a missing key passes only !=
  repeated --where: all pass, --any: one passes; --icase: text case-insensitive
--sort [-]<key>: - descending, missing values last · --limit <n>: the first n, the rest counted on stderr · --count: {count} of every match
--fields <a,b,…>: those keys of each item; an object root with no --where, --keys, --sort, --limit: of the object itself,
  unless a map of records (every value an object) on which no field resolves
--keys: each match's id, name, key, skill or path, else its index; on an object: its keys
missing file or path, or not JSON → null on stdout, the reason on stderr, exit 0; exit 2 bad arguments
module: splitQuery(args) → {own, query} (every option but --all) · parseQuery(args) · select(node, query) → {value, more} · print(result)`;
const OPS = ["!=", "~=", "<=", ">=", "=", "<", ">"];
const ORDER = {
  "<": (o) => o < 0,
  ">": (o) => o > 0,
  "<=": (o) => o <= 0,
  ">=": (o) => o >= 0,
};

export function parseQuery(args) {
  const query = {
    positional: [],
    where: [],
    any: false,
    icase: false,
    sort: null,
    limit: null,
    fields: null,
    keys: false,
    count: false,
    all: false,
  };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (["--any", "--icase", "--keys", "--count", "--all"].includes(arg))
      query[arg.slice(2)] = true;
    else if (["--where", "--fields", "--sort", "--limit"].includes(arg)) {
      if (i + 1 >= args.length) throw new Error(`${arg} needs a value`);
      const value = args[(i += 1)];
      if (arg === "--fields")
        query.fields = value
          .split(",")
          .map((f) => f.trim())
          .filter(Boolean);
      else if (arg === "--sort") query.sort = value;
      else if (arg === "--limit") {
        if (!/^\d+$/.test(value))
          throw new Error("--limit takes a whole number");
        query.limit = Number(value);
      } else {
        const at = value.search(/[!~<>=]/);
        const op = at < 1 ? null : OPS.find((o) => value.startsWith(o, at));
        if (!op)
          throw new Error(
            "--where takes <key><op><value>, <op> one of = != ~= < > <= >=",
          );
        query.where.push({
          key: value.slice(0, at),
          op,
          value: value.slice(at + op.length),
        });
      }
    } else if (arg.startsWith("--")) throw new Error(`unknown option ${arg}`);
    else query.positional.push(arg);
  }
  return query;
}

export function splitQuery(args) {
  const own = [];
  const query = [];
  for (let i = 0; i < args.length; i += 1) {
    if (["--where", "--sort", "--limit", "--fields"].includes(args[i]))
      query.push(args[i], args[(i += 1)]);
    else if (["--any", "--icase", "--keys", "--count"].includes(args[i]))
      query.push(args[i]);
    else own.push(args[i]);
  }
  return { own, query: query.filter((a) => a !== undefined) };
}

const dig = (value, keys) =>
  keys.reduce(
    (node, key) =>
      node === undefined || node === null ? undefined : node[key],
    value,
  );
const text = (value, icase) =>
  icase ? String(value).toLowerCase() : String(value);
const glob = (pattern, icase) =>
  new RegExp(
    `^${pattern
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/\?/g, ".")}$`,
    icase ? "is" : "s",
  );
const number = (value) =>
  value !== "" && value !== null && !Number.isNaN(Number(value))
    ? Number(value)
    : null;

function compare(a, b, icase) {
  const x = number(a);
  const y = number(b);
  if (x !== null && y !== null) return x - y;
  return text(a, icase).localeCompare(text(b, icase));
}

function passes(value, { op, value: wanted }, icase) {
  if (value === undefined || value === null) return op === "!=";
  if (Array.isArray(value)) {
    if (op === "!=")
      return value.every((v) => passes(v, { op, value: wanted }, icase));
    return value.some((v) => passes(v, { op, value: wanted }, icase));
  }
  if (typeof value === "object") value = JSON.stringify(value);
  if (op === "=" || op === "!=") {
    const hit = /[*?]/.test(wanted)
      ? glob(wanted, icase).test(String(value))
      : text(value, icase) === text(wanted, icase);
    return op === "=" ? hit : !hit;
  }
  if (op === "~=") return text(value, icase).includes(text(wanted, icase));
  return ORDER[op](compare(value, wanted, icase));
}

function describe(value) {
  if (Array.isArray(value)) return { type: "array", size: value.length };
  if (value && typeof value === "object")
    return { type: "object", size: Object.keys(value).length };
  return { type: value === null ? "null" : typeof value };
}

function shape(node) {
  if (Array.isArray(node))
    return {
      ...describe(node),
      item_keys: [
        ...new Set(
          node.filter((v) => v && typeof v === "object").flatMap(Object.keys),
        ),
      ],
    };
  if (node && typeof node === "object")
    return Object.fromEntries(
      Object.entries(node).map(([k, v]) => [k, describe(v)]),
    );
  return describe(node);
}

export function select(node, query) {
  const narrowed =
    query.where.length ||
    query.fields ||
    query.keys ||
    query.sort ||
    query.limit !== null;
  if (!narrowed && !query.count && !query.all && query.positional.length < 2)
    return { value: shape(node), more: 0 };
  const matches = (item) =>
    (query.any ? query.where.some : query.where.every).call(query.where, (c) =>
      passes(dig(item, c.key.split(".")), c, query.icase),
    );
  const pick = (item) =>
    query.fields && item && typeof item === "object"
      ? Object.fromEntries(
          query.fields.map((f) => [f, dig(item, f.split(".")) ?? null]),
        )
      : item;
  const isMap = (o) =>
    Object.values(o).every(
      (v) => v && typeof v === "object" && !Array.isArray(v),
    );
  const record =
    !Array.isArray(node) &&
    node &&
    typeof node === "object" &&
    query.fields &&
    !query.where.length &&
    !query.keys &&
    !query.sort &&
    query.limit === null &&
    (query.fields.some((f) => dig(node, f.split(".")) !== undefined) ||
      !isMap(node));
  if (record)
    return { value: query.count ? { count: 1 } : pick(node), more: 0 };
  let entries;
  if (Array.isArray(node)) entries = node.map((item, index) => [index, item]);
  else if (node && typeof node === "object" && narrowed)
    entries = Object.entries(node).filter(
      ([, v]) => !query.where.length || (v && typeof v === "object"),
    );
  else
    return {
      value: query.count
        ? {
            count:
              node && typeof node === "object" ? Object.keys(node).length : 0,
          }
        : node,
      more: 0,
    };
  if (query.where.length) entries = entries.filter(([, item]) => matches(item));
  if (query.sort) {
    const desc = query.sort.startsWith("-");
    const keys = (desc ? query.sort.slice(1) : query.sort).split(".");
    entries.sort(([, a], [, b]) => {
      const x = dig(a, keys);
      const y = dig(b, keys);
      if (x === undefined || x === null)
        return y === undefined || y === null ? 0 : 1;
      if (y === undefined || y === null) return -1;
      return desc ? compare(y, x, query.icase) : compare(x, y, query.icase);
    });
  }
  if (query.count) return { value: { count: entries.length }, more: 0 };
  const total = entries.length;
  if (query.limit !== null) entries = entries.slice(0, query.limit);
  const more = total - entries.length;
  if (query.keys)
    return {
      value: entries.map(([key, item]) =>
        Array.isArray(node)
          ? (item?.id ??
            item?.name ??
            item?.key ??
            item?.skill ??
            item?.path ??
            key)
          : key,
      ),
      more,
    };
  const value = Array.isArray(node)
    ? entries.map(([, item]) => pick(item))
    : Object.fromEntries(entries.map(([key, item]) => [key, pick(item)]));
  return { value, more };
}

export function print({ value, more }) {
  if (more > 0)
    process.stderr.write(`query: ${more} more match(es) not shown (--limit)\n`);
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function main() {
  process.stdout.on("error", (error) =>
    process.exit(error.code === "EPIPE" ? 0 : 1),
  );
  const fail = (message) => {
    process.stderr.write(`query: ${message}\n${USAGE}\n`);
    process.exit(2);
  };
  const absent = (message) => {
    process.stderr.write(`query: ${message}\n`);
    process.stdout.write("null\n");
    process.exit(0);
  };
  let query;
  try {
    query = parseQuery(process.argv.slice(2));
  } catch (error) {
    fail(error.message);
  }
  if (query.positional.length < 1 || query.positional.length > 2)
    fail("one <file> and an optional <path>");
  const [file, path] = query.positional;
  if (!existsSync(file)) absent(`${file} not found`);
  let doc;
  try {
    doc = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    absent(`${file}: not JSON: ${error.message}`);
  }
  const node = path ? dig(doc, path.split(".")) : doc;
  if (node === undefined) absent(`${path} not found in ${file}`);
  print(select(node, query));
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
)
  main();
