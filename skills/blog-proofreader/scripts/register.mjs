#!/usr/bin/env node
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

const USAGE = `usage: node register.mjs <file> set <path> [--json] <value>   the value at <path>: a string, or JSON with --json; path . takes --json <object> only
       node register.mjs <file> upsert <path> --key <k> <object>   the array item at <path> whose <k> equals the object's replaced, else appended
       node register.mjs <file> remove <path> --where <k>=<v>…   the array items at <path> matching every --where dropped; none dropped → nothing written
the only writer of a JSON index or register; run from the repo root; <path>: dot-separated keys (array items by index)
missing objects and arrays on the way created; a missing file starts as {}; <object>: JSON
written atomically as 2-space JSON and a newline whenever that text differs from the file (a non-canonical file too); JSON {file, op, path, changed}
exit 1: the file is not JSON, <path> runs through a value that is not an object or array, read or write failure; 2 bad arguments`;
const fail = (message, code) => {
  process.stderr.write(
    `register: ${message}\n${code === 2 ? `${USAGE}\n` : ""}`,
  );
  process.exit(code);
};

const [file, op, path, ...rest] = process.argv.slice(2);
if (!file || !["set", "upsert", "remove"].includes(op) || !path)
  fail("a <file>, an operation and a <path>", 2);
const json = (text, what) => {
  try {
    return JSON.parse(text);
  } catch {
    return fail(`${what} is not JSON: ${text}`, 2);
  }
};

let doc = {};
let before = null;
if (existsSync(file)) {
  try {
    before = readFileSync(file, "utf8");
  } catch (error) {
    fail(
      `${file} cannot be read (${error.code ?? error.message}); nothing written`,
      1,
    );
  }
  try {
    doc = JSON.parse(before);
  } catch (error) {
    fail(
      `${file} is not JSON (${error.message.replace(/\s+/g, " ")}); fix or remove it, nothing written`,
      1,
    );
  }
}

let dropped = null;
const keys = path === "." ? [] : path.split(".");
// the container holding the last key, created on the way; an array where the next key is a number
const parent = () => {
  let node = doc;
  keys.slice(0, -1).forEach((key, i) => {
    if (node === null || typeof node !== "object")
      fail(`${keys.slice(0, i).join(".")} is not an object or array`, 1);
    if (node[key] === undefined)
      node[key] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    node = node[key];
  });
  if (node === null || typeof node !== "object")
    fail(`${keys.slice(0, -1).join(".") || "."} is not an object or array`, 1);
  return node;
};
const place = (value) => {
  if (keys.length === 0) doc = value;
  else parent()[keys.at(-1)] = value;
};
const arrayAt = () => {
  const list = keys.length ? parent()[keys.at(-1)] : doc;
  if (list === undefined) {
    place([]);
    return arrayAt();
  }
  if (!Array.isArray(list)) fail(`${path} is not an array`, 1);
  return list;
};

if (op === "set") {
  const asJson = rest[0] === "--json";
  if (rest.length !== (asJson ? 2 : 1))
    fail("set takes one <value>, or --json <value>", 2);
  const value = asJson ? json(rest[1], "<value>") : rest[0];
  if (
    keys.length === 0 &&
    (!value || typeof value !== "object" || Array.isArray(value))
  )
    fail("set . takes --json <object>", 2);
  place(value);
} else if (op === "upsert") {
  if (rest.length !== 3 || rest[0] !== "--key")
    fail("upsert takes --key <k> <object>", 2);
  const [, key, text] = rest;
  const item = json(text, "<object>");
  if (
    !item ||
    typeof item !== "object" ||
    Array.isArray(item) ||
    item[key] === undefined
  )
    fail(`<object> must be an object with "${key}"`, 2);
  const list = arrayAt();
  const at = list.findIndex(
    (entry) => entry && String(entry[key]) === String(item[key]),
  );
  if (at === -1) list.push(item);
  else list[at] = item;
} else {
  const where = [];
  for (let i = 0; i < rest.length; i += 2) {
    const at = rest[i] === "--where" ? (rest[i + 1] ?? "").indexOf("=") : -1;
    if (at < 1) fail("remove takes --where <k>=<v>…", 2);
    where.push([rest[i + 1].slice(0, at), rest[i + 1].slice(at + 1)]);
  }
  if (!where.length) fail("remove takes --where <k>=<v>…", 2);
  const list = arrayAt();
  const kept = list.filter(
    (entry) => !where.every(([k, v]) => entry && String(entry[k]) === v),
  );
  dropped = list.length - kept.length;
  list.splice(0, list.length, ...kept);
}

const text = `${JSON.stringify(doc, null, 2)}\n`;
const changed = dropped !== 0 && text !== before;
if (changed) {
  const temp = `${file}.${process.pid}.tmp`;
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(temp, text);
    renameSync(temp, file);
  } catch (error) {
    try {
      rmSync(temp, { force: true });
    } catch {
      // a leftover temp file never hides the write failure
    }
    fail(
      `${file} cannot be written (${error.code ?? error.message}); nothing written`,
      1,
    );
  }
}
process.stdout.write(`${JSON.stringify({ file, op, path, changed })}\n`);
