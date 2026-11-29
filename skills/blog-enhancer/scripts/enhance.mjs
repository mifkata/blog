#!/usr/bin/env node
// enhance.mjs: post, element, link and insert-only checks. Node 22+, no dependencies.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const USAGE = `usage: node enhance.mjs <command> …
  init <records-root>                          create the records root, its .gitignore (*) and subfolders
  elements <content-dir>… [--components-dir DIR]… [--catalog <records-root>] [--json]
                                               elements available to posts and notes, Markdown/MDX plugins, house usage samples,
                                               diff vs catalog
  posts <content-dir>… [--json]                every post and note: slug, collection, status, date, title, tags
  post <post-file> [--json]                    outline, blocks with hashes, links, code, unlinked terms, status
  show <post-file> (--para L | --section L | --lines A-B) [--mark A-B]… [--insert-after L]… [--context N]
                                               verbatim numbered lines for a proposal's context block
  verify <base-file> <post-file> [--json]      insert-only check of the post against its start-of-run copy
  links <url>… [--json]                        fetch each URL: status, final URL, content type, title
  search <query…> [--n 10] [--json]            fallback web search (DuckDuckGo HTML): result URLs and titles
  index <records-root> [--print]               rebuild <records-root>/register.json and index.md from the record files;
                                               --print: index.md to stdout, nothing written`;

const POST_EXT = [".mdx", ".md"];
const COMP_EXT = [".astro", ".tsx", ".jsx", ".svelte", ".vue", ".ts", ".js"];
const DATE_FIELDS = ["pubDate", "date", "publishDate", "published", "pubdate"];
const UPDATED_FIELDS = [
  "updatedDate",
  "updated",
  "lastModified",
  "modified",
  "updatedAt",
];
const FENCE = /^\s*(`{3,}|~{3,})/;
const LINK = /(?<!!)\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

// ---------- generic ----------

const die = (msg) => {
  process.stderr.write(`${msg}\n${USAGE}\n`);
  process.exit(2);
};
const read = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const hash = (s, n = 10) =>
  createHash("sha256").update(s).digest("hex").slice(0, n);
const squash = (s, limit) => {
  const t = String(s).replace(/\s+/g, " ").trim();
  return limit && t.length > limit ? `${t.slice(0, limit - 1)}…` : t;
};
const visible = (s) => squash(s.replace(LINK, "$1"));
// first [test, value] pair whose test holds, else the fallback
const pick = (pairs, fallback) => pairs.find(([ok]) => ok)?.[1] ?? fallback;
const today = () => new Date().toISOString().slice(0, 10);

function args(argv, spec) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      out._.push(a);
      continue;
    }
    const key = a.slice(2);
    if (!(key in spec)) die(`unknown option ${a}`);
    if (spec[key] === "bool") out[key] = true;
    else {
      const v = argv[++i];
      if (v === undefined) die(`${a} needs a value`);
      if (spec[key] === "list") (out[key] ??= []).push(v);
      else out[key] = v;
    }
  }
  return out;
}

function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, exts));
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out.sort();
}

function projectRoot(start) {
  let d = path.resolve(start);
  for (;;) {
    if (
      fs.existsSync(path.join(d, "package.json")) ||
      fs.readdirSync(d).some((f) => f.startsWith("astro.config."))
    )
      return d;
    const p = path.dirname(d);
    if (p === d) return process.cwd();
    d = p;
  }
}

const rel = (p, root) => (p ? path.relative(root, p) : null);

// ---------- frontmatter ----------

function splitFm(lines) {
  if (lines[0]?.trim() === "---") {
    for (let i = 1; i < lines.length; i++)
      if (lines[i].trim() === "---") return [lines.slice(1, i), i + 1];
  }
  return [[], 0];
}

function scalar(v) {
  const t = v.trim();
  if (t === "true" || t === "false") return t === "true";
  if (t.startsWith("[") && t.endsWith("]")) {
    try {
      return JSON.parse(t);
    } catch {
      return t
        .slice(1, -1)
        .split(",")
        .map((x) => x.trim().replace(/^['"]|['"]$/g, ""))
        .filter(Boolean);
    }
  }
  if (t.length >= 2 && t[0] === t.at(-1) && `'"`.includes(t[0]))
    return t.slice(1, -1);
  return t;
}

function parseFm(fmLines) {
  const d = {};
  const keyRe = /^([A-Za-z_][\w-]*):\s*(.*)$/;
  for (let i = 0; i < fmLines.length;) {
    const m = keyRe.exec(fmLines[i]);
    if (!m) {
      i++;
      continue;
    }
    const [, key, raw] = m;
    const block = [];
    i++;
    while (
      i < fmLines.length &&
      (/^[\s-]/.test(fmLines[i]) || !fmLines[i].trim())
    )
      block.push(fmLines[i++]);
    if (/^[|>]/.test(raw))
      d[key] = block
        .map((b) => b.trim())
        .join(raw[0] === "|" ? "\n" : " ")
        .trim();
    else if (!raw.trim() && block.some((b) => /^\s*-\s/.test(b)))
      d[key] = block
        .filter((b) => b.trim())
        .map((b) => scalar(b.trim().replace(/^-\s*/, "")));
    else if (!raw.trim()) d[key] = squash(block.join(" "));
    else
      d[key] = block.length ? squash([raw, ...block].join(" ")) : scalar(raw);
  }
  return d;
}

function parseDate(v) {
  if (v === undefined || v === null || typeof v === "boolean") return null;
  const t = String(v).trim();
  const d = /^\d{4}-\d{2}-\d{2}/.test(t)
    ? new Date(t.length === 10 ? `${t}T00:00:00Z` : t)
    : new Date(t);
  return Number.isNaN(d.getTime()) ? null : d;
}

// ---------- document ----------

class Doc {
  constructor(file) {
    this.file = file;
    this.text = read(file);
    this.lines = this.text.split("\n");
    if (this.lines.at(-1) === "") this.lines.pop();
    const [fm, bodyStart] = splitFm(this.lines);
    this.fmLines = fm;
    this.bodyStart = bodyStart;
    this.fm = parseFm(fm);
    this.kinds = classify(this.lines, bodyStart);
    // same-length prose text: code, imports and frontmatter blanked, so offsets map to lines
    this.starts = [];
    let off = 0;
    const parts = this.lines.map((ln, i) => {
      this.starts.push(off);
      off += ln.length + 1;
      return ["text", "heading", "blank"].includes(this.kinds[i])
        ? ln
        : " ".repeat(ln.length);
    });
    this.proseWithCode = parts.join("\n");
    this.prose = this.proseWithCode.replace(/`[^`\n]*`/g, (m) =>
      " ".repeat(m.length),
    );
  }
  lineOf(off) {
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid] <= off) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  }
  get tags() {
    return (this._tags ??= scanTags(this));
  }
  imports() {
    return parseImports(
      this.lines
        .map((l, i) => (this.kinds[i] === "import" ? l : ""))
        .join("\n"),
    );
  }
  headings() {
    return this.lines.flatMap((l, i) =>
      this.kinds[i] === "heading"
        ? [
            {
              line: i + 1,
              level: /^#+/.exec(l.trim())[0].length,
              text: visible(l.trim().replace(/^#+\s*/, "")),
            },
          ]
        : [],
    );
  }
  status() {
    const fm = this.fm;
    const pubKey = DATE_FIELDS.find(
      (k) => k in fm && typeof fm[k] !== "boolean",
    );
    const updKey = UPDATED_FIELDS.find((k) => k in fm);
    const pub = pubKey ? parseDate(fm[pubKey]) : null;
    const draft = fm.draft === true || fm.published === false;
    const status = pick(
      [
        [draft, "draft"],
        [!pub, "unknown"],
        [pub > new Date(), "scheduled"],
      ],
      "published",
    );
    const dateLines = this.fmLines
      .map((l, i) => [i + 2, l])
      .filter(([, l]) =>
        new RegExp(
          `^(${[...DATE_FIELDS, ...UPDATED_FIELDS, "draft"].join("|")}):`,
        ).test(l),
      )
      .map(([n, l]) => `L${n} ${l.trim()}`);
    return {
      status,
      pubField: pubKey ?? null,
      pub: pubKey ? String(fm[pubKey]) : null,
      updatedField: updKey ?? null,
      updated: updKey ? String(fm[updKey]) : null,
      dateLines,
    };
  }
}

function classify(lines, start) {
  const kinds = lines.map(() => "fm");
  let fence = null;
  let inImport = false;
  for (let i = start; i < lines.length; i++) {
    const ln = lines[i];
    const s = ln.trim();
    if (fence) {
      kinds[i] = "code";
      if (s.startsWith(fence) && s.replace(/[`~]/g, "") === "") {
        kinds[i] = "fence";
        fence = null;
      }
      continue;
    }
    const m = FENCE.exec(ln);
    if (m) {
      fence = m[1];
      kinds[i] = "fence";
      continue;
    }
    if (inImport) {
      kinds[i] = "import";
      if (/from\s+['"]/.test(s)) inImport = false;
      continue;
    }
    if (/^(import|export)\s/.test(ln)) {
      kinds[i] = "import";
      if (ln.startsWith("import") && !/from\s+['"]|^import\s+['"]/.test(s))
        inImport = true;
      continue;
    }
    kinds[i] = pick(
      [
        [!s, "blank"],
        [/^#{1,6}\s/.test(s), "heading"],
      ],
      "text",
    );
  }
  return kinds;
}

function parseImports(src) {
  const out = [];
  for (const m of src.matchAll(
    /^import\s+([\s\S]+?)\s+from\s+['"]([^'"]+)['"]/gm,
  )) {
    const [, spec, from] = m;
    const names = [];
    const def = /^([A-Za-z_$][\w$]*)/.exec(spec);
    if (def) names.push(def[1]);
    const br = /\{([^}]*)\}/.exec(spec);
    if (br)
      for (const p of br[1]
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean))
        names.push(
          p
            .split(/\s+as\s+/)
            .at(-1)
            .trim(),
        );
    const ns = /\*\s+as\s+(\w+)/.exec(spec);
    if (ns) names.push(ns[1]);
    out.push({ from, names, text: squash(m[0]) });
  }
  return out;
}

// Opening/closing component tags outside code, with line spans.
function scanTags(doc) {
  const s = doc.prose;
  const re = /<(\/?)([A-Z][\w.]*)/g;
  const raw = [];
  let m;
  while ((m = re.exec(s))) {
    let i = re.lastIndex;
    let depth = 0;
    let q = null;
    for (; i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === q && s[i - 1] !== "\\") q = null;
      } else if (
        `"'\``.includes(c) &&
        (depth > 0 || /=\s*$/.test(s.slice(re.lastIndex, i)))
      )
        q = c;
      else if (c === "{") depth++;
      else if (c === "}") depth = Math.max(0, depth - 1);
      else if (c === ">" && depth === 0) break;
    }
    const attrs = s.slice(re.lastIndex, i);
    raw.push({
      closing: m[1] === "/",
      name: m[2],
      start: m.index,
      end: i + 1,
      attrs,
      self: attrs.trimEnd().endsWith("/"),
    });
    re.lastIndex = i + 1;
  }
  const tags = [];
  const stack = [];
  for (const t of raw) {
    if (t.closing) {
      const k = stack.map((x) => x.name).lastIndexOf(t.name);
      if (k >= 0) {
        const open = stack.splice(k)[0];
        open.end = t.end;
        open.endLine = doc.lineOf(t.start);
      }
      continue;
    }
    const tag = {
      name: t.name,
      start: t.start,
      end: t.end,
      line: doc.lineOf(t.start),
      endLine: doc.lineOf(t.end - 1),
      props: propNames(t.attrs),
      attrs: squash(t.attrs.replace(/\/\s*$/, ""), 120),
      self: t.self,
    };
    tags.push(tag);
    if (!t.self) stack.push(tag);
  }
  for (const open of stack) open.unclosed = true;
  return tags;
}

function propNames(attrs) {
  let a = attrs.replace(/"[^"]*"|'[^']*'/g, '""');
  for (let k = 0; k < 5 && /\{[^{}]*\}/.test(a); k++)
    a = a.replace(/\{[^{}]*\}/g, "{}");
  return [...a.matchAll(/(?:^|\s)([A-Za-z_][\w-]*)(?=\s*=|\s|\/|$)/g)].map(
    (m) => m[1],
  );
}

function slugOf(file, blogDir) {
  let r = path.relative(blogDir, file).replace(/\.(mdx|md)$/, "");
  if (path.basename(r) === "index") r = path.dirname(r);
  return r.split(path.sep).join("/");
}

// Block = blank-separated unit; fenced code and multi-line components are one block each.
function blocks(doc) {
  const out = [];
  const spans = doc.tags.filter((t) => !t.self && t.endLine > t.line);
  let i = doc.bodyStart;
  while (i < doc.lines.length) {
    const k = doc.kinds[i];
    if (k === "blank" || k === "import") {
      i++;
      continue;
    }
    const line = i + 1;
    const comp = spans.find(
      (t) => t.line === line && doc.lines[i].trimStart().startsWith("<"),
    );
    let end;
    let type;
    if (comp) {
      end = comp.endLine;
      type = `<${comp.name}>`;
    } else if (k === "fence") {
      end = line;
      while (end < doc.lines.length && doc.kinds[end] === "code") end++;
      end++;
      type = "code";
    } else if (k === "heading") {
      end = line;
      type = "heading";
    } else {
      end = line;
      while (
        end < doc.lines.length &&
        ["text"].includes(doc.kinds[end]) &&
        doc.lines[end].trim()
      )
        end++;
      const first = doc.lines[i].trimStart();
      type = pick(
        [
          [/^([-*+]|\d+[.)])\s/.test(first), "list"],
          [first.startsWith(">"), "quote"],
          [first.startsWith("|"), "table"],
          [first.startsWith("<"), "element"],
        ],
        "p",
      );
    }
    const text = doc.lines.slice(i, end).join("\n");
    out.push({
      start: line,
      end,
      type,
      words: visible(text).split(" ").filter(Boolean).length,
      hash: hash(visible(text)),
    });
    i = end;
  }
  return out;
}

function headingBefore(heads, line) {
  let h = null;
  for (const x of heads) if (x.line <= line) h = x;
  return h;
}

function linkKey(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const parts = u.pathname.split("/").filter(Boolean);
    if (host === "github.com" && parts.length >= 2)
      return `github.com/${parts[0]}/${parts[1]}`.toLowerCase();
    return `${host}${u.pathname.replace(/\/+$/, "")}${u.search}`;
  } catch {
    return url.replace(/\/+$/, "");
  }
}

function postLinks(doc) {
  const out = [];
  for (const m of doc.prose.matchAll(LINK))
    out.push({ line: doc.lineOf(m.index), text: m[1], url: m[2] });
  for (const t of doc.tags)
    for (const a of t.attrs.matchAll(/(?:url|href|src)=["']([^"']+)["']/g))
      out.push({ line: t.line, text: `<${t.name}>`, url: a[1] });
  return out.map((l) => ({
    ...l,
    external: /^https?:\/\//.test(l.url),
    key: /^https?:\/\//.test(l.url) ? linkKey(l.url) : l.url,
  }));
}

// ---------- module resolution ----------

function loadAliases(root) {
  try {
    const raw = read(path.join(root, "tsconfig.json"))
      .replace(
        /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
        (_, s) => s ?? "",
      )
      .replace(/,(\s*[}\]])/g, "$1");
    const co = JSON.parse(raw).compilerOptions ?? {};
    const base = path.join(root, co.baseUrl ?? ".");
    return Object.entries(co.paths ?? {})
      .filter(([, v]) => v?.length)
      .map(([k, v]) => [
        k.replace(/\*$/, ""),
        path.join(base, v[0].replace(/\*$/, "")),
      ])
      .sort((a, b) => b[0].length - a[0].length);
  } catch {
    return [];
  }
}

function resolveFile(base) {
  const cands = [
    base,
    ...COMP_EXT.map((e) => base + e),
    ...COMP_EXT.map((e) => path.join(base, `index${e}`)),
  ];
  return cands.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) ?? null;
}

function resolveSpec(fromFile, spec, aliases) {
  if (spec.startsWith("."))
    return resolveFile(path.resolve(path.dirname(fromFile), spec));
  const a = aliases.find(([pre]) => pre && spec.startsWith(pre));
  return a ? resolveFile(path.join(a[1], spec.slice(a[0].length))) : null;
}

// name → component file, following re-exports in barrel files
function barrelExports(file) {
  const out = {};
  if (!file || !/\.(ts|js|mjs)$/.test(file)) return out;
  for (const m of read(file).matchAll(
    /export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g,
  )) {
    const target = resolveFile(path.resolve(path.dirname(file), m[2]));
    for (const part of m[1]
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)) {
      const name = part
        .split(/\s+as\s+/)
        .at(-1)
        .trim();
      out[name] = target;
    }
  }
  return out;
}

function componentApi(file) {
  if (!file) return { props: null, slots: [] };
  const s = read(file);
  let props = null;
  const m = /(?:interface\s+\w*Props\b[^{]*|type\s+\w*Props\s*=\s*)\{/.exec(s);
  if (m) {
    let j = m.index + m[0].length;
    let depth = 1;
    const i = j;
    while (j < s.length && depth) {
      if (s[j] === "{") depth++;
      else if (s[j] === "}") depth--;
      j++;
    }
    props = squash(
      s
        .slice(i, j - 1)
        .replace(/\/\*\*?[\s\S]*?\*\//g, "")
        .replace(/\/\/[^\n]*/g, ""),
      300,
    );
  } else {
    const d = /const\s*\{([^}]*)\}\s*=\s*Astro\.props/.exec(s);
    if (d) props = squash(d[1], 300);
  }
  const slots = [
    ...new Set(
      [...s.matchAll(/<slot(?:\s+name=["']([^"']+)["'])?/g)].map(
        (x) => x[1] ?? "default",
      ),
    ),
  ];
  if (!slots.length && /\bchildren\b/.test(s)) slots.push("default (children)");
  return { props, slots };
}

function storiesFor(file) {
  if (!file) return null;
  const dir = path.dirname(file);
  const base = path.basename(file).replace(/\.[^.]+$/, "");
  const all = fs
    .readdirSync(dir)
    .filter((f) => /\.stories\.(ts|tsx|js|jsx|mdx)$/.test(f));
  const own = all.find((f) => f.startsWith(`${base}.`));
  return own ? path.join(dir, own) : null;
}

// remark/rehype plugins listed in astro.config.*: list, local name, module or defining file
function astroPlugins(root) {
  const file = fs
    .readdirSync(root)
    .find((f) => /^astro\.config\.(mjs|js|ts|mts|cjs|cts)$/.test(f));
  if (!file) return { file: null, plugins: [] };
  const src = read(path.join(root, file)).replace(
    /\/\*[\s\S]*?\*\/|(^|[^:])\/\/[^\n]*/g,
    "$1",
  );
  const imported = new Map(
    parseImports(src).flatMap((i) => i.names.map((n) => [n, i.from])),
  );
  const out = [];
  for (const m of src.matchAll(/\b(remark|rehype)Plugins\s*:\s*\[/g)) {
    let j = m.index + m[0].length;
    let depth = 1;
    const start = j;
    while (j < src.length && depth) {
      if (src[j] === "[") depth++;
      else if (src[j] === "]") depth--;
      j++;
    }
    const body = src.slice(start, j - 1);
    const add = (name, from) => {
      if (from && !out.some((p) => p.list === m[1] && p.from === from))
        out.push({ list: m[1], name, from });
    };
    for (const [name] of body
      .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, '""')
      .matchAll(/[A-Za-z_$][\w$]*/g))
      add(
        name,
        imported.get(name) ??
          (new RegExp(
            `\\b(function|const|let|var)\\s+${name.replace(/\$/g, "\\$")}\\b`,
          ).test(src)
            ? file
            : null),
      );
    for (const s of body.matchAll(
      /["']((?:@[\w.-]+\/)?(?:remark|rehype)-[\w./-]+)["']/g,
    ))
      add(s[1], s[1]);
  }
  return { file, plugins: out };
}

// ---------- commands ----------

function cmdInit(a) {
  const root = a._[0] ?? die("init needs <records-root>");
  for (const d of ["elements", "posts", "house-rules"])
    fs.mkdirSync(path.join(root, d), { recursive: true });
  const gi = path.join(root, ".gitignore");
  if (!fs.existsSync(gi)) fs.writeFileSync(gi, "*\n");
  console.log(`ready ${root} · .gitignore: ${read(gi).trim()}`);
}

function contentDirs(a, cmd) {
  if (!a._.length) die(`${cmd} needs <content-dir>…`);
  for (const d of a._)
    if (!fs.existsSync(d) || !fs.statSync(d).isDirectory())
      die(`${cmd}: ${d} is not a directory`);
  return a._;
}

function loadPosts(dirs) {
  return dirs.flatMap((dir) =>
    walk(dir, POST_EXT).flatMap((f) => {
      try {
        return [Object.assign(new Doc(f), { dir })];
      } catch (e) {
        process.stderr.write(`skip ${f}: ${e.message}\n`);
        return [];
      }
    }),
  );
}

function cmdPosts(a) {
  const rows = loadPosts(contentDirs(a, "posts"))
    .map((d) => {
      const st = d.status();
      return {
        slug: slugOf(d.file, d.dir),
        collection: path.basename(path.resolve(d.dir)),
        file: d.file,
        status: st.status,
        pub: st.pub,
        title: d.fm.title ?? "",
        tags: d.fm.tags ?? [],
        description: squash(d.fm.description ?? "", 140),
      };
    })
    .sort(
      (x, y) =>
        (parseDate(y.pub)?.getTime() ?? 0) - (parseDate(x.pub)?.getTime() ?? 0),
    );
  if (a.json) return console.log(JSON.stringify(rows, null, 1));
  console.log(
    rows
      .map(
        (r) =>
          `${r.slug} · ${r.collection} · ${r.status} · ${r.pub ?? "-"} · ${r.title} · [${[].concat(r.tags).join(", ")}]\n  ${r.description}`,
      )
      .join("\n"),
  );
}

function sampleOf(doc, t) {
  const lines = doc.lines.slice(t.line - 1, t.endLine);
  return lines.length > 8
    ? [
        ...lines.slice(0, 7),
        `${lines[0].match(/^\s*/)[0]}… (${lines.length - 7} more lines)`,
      ]
    : lines;
}

function cmdElements(a) {
  const dirs = contentDirs(a, "elements");
  const blogDir = dirs.join(" ");
  const root = projectRoot(dirs[0]);
  const aliases = loadAliases(root);
  const docs = loadPosts(dirs);
  const comps = new Map();
  const comp = (name) => {
    if (!comps.has(name))
      comps.set(name, {
        name,
        posts: new Set(),
        uses: 0,
        file: null,
        specs: new Set(),
        noImport: 0,
        propsUsed: {},
        samples: [],
        seen: new Set(),
      });
    return comps.get(name);
  };
  // available components: barrels and component files in --components-dir
  for (const dir of (a["components-dir"] ?? []).map((d) => path.resolve(d))) {
    const barrel = resolveFile(path.join(dir, "index"));
    for (const [name, file] of Object.entries(barrelExports(barrel)))
      comp(name).file ??= file;
    for (const f of walk(
      dir,
      COMP_EXT.filter((e) => ![".ts", ".js"].includes(e)),
    )) {
      const name = path.basename(f).replace(/\.[^.]+$/, "");
      if (/\.(stories|test|spec)$/.test(name) || !/^[A-Z]/.test(name)) continue;
      if (path.basename(path.dirname(f)) === name || path.dirname(f) === dir)
        comp(name).file ??= f;
    }
  }
  const syntax = new Map();
  const syn = (key) => {
    if (!syntax.has(key))
      syntax.set(key, {
        key,
        posts: new Set(),
        uses: 0,
        samples: [],
        extra: {},
      });
    return syntax.get(key);
  };
  const bump = (o, k) => (o[k] = (o[k] ?? 0) + 1);
  for (const d of docs) {
    const slug = slugOf(d.file, d.dir);
    const imps = d.imports();
    const byName = Object.fromEntries(
      imps.flatMap((i) => i.names.map((n) => [n, i])),
    );
    for (const t of d.tags) {
      const c = comp(t.name);
      c.posts.add(slug);
      c.uses++;
      for (const p of t.props) bump(c.propsUsed, p);
      const imp = byName[t.name.split(".")[0]];
      if (imp) {
        c.specs.add(`{ ${t.name} } from "${imp.from}"`);
        if (!c.file) {
          const f = resolveSpec(d.file, imp.from, aliases);
          c.file = barrelExports(f)[t.name] ?? f;
        }
      } else c.noImport++;
      const sig = `${t.props.sort().join(",")}|${t.self}`;
      if (
        c.samples.length < 3 &&
        !c.seen.has(sig) &&
        !c.seen.has(`${slug}:${t.line}`)
      ) {
        c.seen.add(sig).add(`${slug}:${t.line}`);
        c.samples.push({ at: `${slug} L${t.line}`, lines: sampleOf(d, t) });
      }
    }
    // syntax elements
    const add = (key, line, lines) => {
      const s = syn(key);
      s.posts.add(slug);
      s.uses++;
      if (s.samples.length < 2 && !s.samples.some((x) => x.at.startsWith(slug)))
        s.samples.push({ at: `${slug} L${line}`, lines });
      return s;
    };
    const spans = d.tags.filter((t) => !t.self);
    for (let i = d.bodyStart; i < d.lines.length; i++) {
      const ln = d.lines[i];
      if (
        d.kinds[i] === "fence" &&
        (i === 0 || d.kinds[i - 1] !== "code") &&
        FENCE.test(ln) &&
        d.kinds[i + 1] !== undefined
      ) {
        // opening fence only
        let j = i + 1;
        while (j < d.lines.length && d.kinds[j] === "code") j++;
        const lang =
          ln
            .trim()
            .replace(/^[`~]+/, "")
            .split(/\s/)[0] || "(none)";
        const wrap = spans
          .filter((t) => t.line < i + 1 && t.endLine > i + 1)
          .at(-1);
        let k = i - 1;
        while (k >= d.bodyStart && !d.lines[k].trim()) k--;
        const cap = /^\s*>\s*`[^`]+`\s*$/.test(d.lines[k] ?? "");
        const s = add(
          "syntax-code-fence",
          i + 1,
          d.lines
            .slice(wrap ? wrap.line - 1 : i, Math.min(j + 1, i + 6))
            .concat(j + 1 > i + 6 ? ["…"] : []),
        );
        bump(s.extra, `lang ${lang}`);
        bump(s.extra, wrap ? `wrapped in <${wrap.name}>` : "unwrapped");
        if (cap)
          add(
            "syntax-code-caption",
            k + 1,
            d.lines.slice(k, i + 2).concat(["…"]),
          );
        i = j;
        continue;
      }
      if (!["text"].includes(d.kinds[i])) continue;
      if (/^\s*>\s*\[![A-Za-z]+\]/.test(ln))
        add("syntax-gfm-alert", i + 1, d.lines.slice(i, i + 3));
      if (/^\s*:::[\w-]+/.test(ln))
        add("syntax-directive", i + 1, d.lines.slice(i, i + 3));
      if (
        /^\s*\|.*\|\s*$/.test(ln) &&
        /^\s*\|[\s:|-]+\|\s*$/.test(d.lines[i + 1] ?? "")
      )
        add("syntax-table", i + 1, d.lines.slice(i, i + 3));
      if (/\[\^[^\]]+\]:/.test(ln)) add("syntax-footnote", i + 1, [ln]);
      if (/!\[[^\]]*\]\(/.test(ln)) add("syntax-image", i + 1, [ln]);
    }
    for (const l of postLinks(d)) {
      if (l.text.startsWith("<")) continue;
      const s = add("syntax-link", l.line, [
        d.lines[l.line - 1].length > 160
          ? `${d.lines[l.line - 1].slice(0, 159)}…`
          : d.lines[l.line - 1],
      ]);
      bump(
        s.extra,
        pick(
          [
            [l.external, "external"],
            [l.url.startsWith("#"), "anchor"],
            [l.url.startsWith("/"), "internal"],
          ],
          "other",
        ),
      );
      if (
        l.url.startsWith("/") &&
        Object.keys(s.extra).filter((k) => k.startsWith("e.g. ")).length < 3
      )
        s.extra[`e.g. ${l.url}`] = 1;
    }
  }
  const out = [];
  for (const c of comps.values()) {
    const { props, slots } = componentApi(c.file);
    const stories = storiesFor(c.file);
    const h = c.file
      ? hash(read(c.file) + (stories ? read(stories) : ""), 12)
      : null;
    out.push({
      key: c.name,
      type: "component",
      file: rel(c.file, root),
      stories: rel(stories, root),
      import:
        [...c.specs][0] ??
        (c.uses && c.noImport === c.uses
          ? "global (used without import)"
          : null),
      props,
      slots,
      hash: h,
      posts: c.posts.size,
      uses: c.uses,
      propsUsed: c.propsUsed,
      samples: c.samples,
    });
  }
  for (const s of syntax.values())
    out.push({
      key: s.key,
      type: "syntax",
      hash: "syntax",
      posts: s.posts.size,
      uses: s.uses,
      extra: s.extra,
      samples: s.samples,
    });
  out.sort((x, y) =>
    x.type === y.type
      ? y.posts - x.posts || y.uses - x.uses
      : pick([[x.type === "component", -1]], 1),
  );
  const cfg = astroPlugins(root);
  // catalog diff
  const diff = { new: [], changed: [], removed: [], unused: [], unchanged: [] };
  if (a.catalog) {
    const cat = new Map();
    for (const row of readRegister(a.catalog)?.elements ?? [])
      if (row?.id) cat.set(String(row.id), row);
    for (const e of out) {
      const c = cat.get(e.key);
      e.catalog = pick(
        [
          [!c || c.status === "withdrawn", "new"],
          [
            c && e.type === "component" && String(c.hash) !== String(e.hash),
            "changed",
          ],
        ],
        "unchanged",
      );
      if (e.catalog === "changed") e.catalogHash = String(c.hash);
      diff[e.catalog].push(e.key);
    }
    for (const [k, c] of cat) {
      if (c.status === "withdrawn" || out.some((e) => e.key === k)) continue;
      const plugin =
        c.type === "syntax" && c.plugin && c.plugin !== "none"
          ? String(c.plugin)
          : null;
      diff[
        plugin &&
        cfg.plugins.some((p) => p.from === plugin || p.name === plugin)
          ? "unused"
          : "removed"
      ].push(k);
    }
  }
  const res = {
    blogDir,
    root,
    posts: docs.length,
    elements: out,
    config: cfg.file,
    plugins: cfg.plugins,
    diff: a.catalog ? diff : null,
  };
  if (a.json) return console.log(JSON.stringify(res, null, 1));
  const lines = [
    `# elements ${blogDir} · ${docs.length} posts · root ${root}`,
    "",
    "## components",
  ];
  for (const e of out) {
    if (
      e.type === "syntax" &&
      lines.at(-1) !== "## syntax" &&
      !lines.includes("## syntax")
    )
      lines.push("", "## syntax");
    const tag = e.catalog
      ? ` · ${e.catalog.toUpperCase()}${e.catalogHash ? ` (catalog ${e.catalogHash} → ${e.hash})` : ""}`
      : "";
    lines.push(
      `- ${e.key}${tag} · ${e.posts}/${docs.length} posts · ${e.uses} uses`,
    );
    if (e.type === "component") {
      lines.push(
        `  file: ${e.file ?? "unresolved"} · import: ${e.import ?? "none in posts"} · hash: ${e.hash ?? "-"}`,
      );
      lines.push(
        `  stories: ${e.stories ?? "none"} · slots: ${e.slots.join(", ") || "none"}`,
      );
      if (e.props) lines.push(`  props: ${e.props}`);
      const pu = Object.entries(e.propsUsed)
        .map(([k, v]) => `${k}×${v}`)
        .join(", ");
      if (pu) lines.push(`  props used: ${pu}`);
    } else if (Object.keys(e.extra).length)
      lines.push(
        `  ${Object.entries(e.extra)
          .map(([k, v]) => (k.startsWith("e.g. ") ? k : `${k}×${v}`))
          .join(" · ")}`,
      );
    for (const s of e.samples)
      lines.push(`  sample ${s.at}:`, ...s.lines.map((l) => `    ${l}`));
  }
  lines.push(
    "",
    `## plugins (${cfg.file ?? "no astro.config.*"})`,
    ...(cfg.plugins.length
      ? cfg.plugins.map((p) => `- ${p.list} ${p.name} ← "${p.from}"`)
      : ["none"]),
  );
  if (a.catalog)
    lines.push(
      "",
      "## catalog diff",
      ...Object.entries(diff).map(([k, v]) => `${k}: ${v.join(", ") || "-"}`),
    );
  console.log(lines.join("\n"));
}

function cmdPost(a) {
  const file = a._[0] ?? die("post needs <post-file>");
  const d = new Doc(file);
  const st = d.status();
  const heads = d.headings();
  const bl = blocks(d);
  const links = postLinks(d);
  const imps = d.imports();
  const imported = new Set(imps.flatMap((i) => i.names));
  const used = [...new Set(d.tags.map((t) => t.name.split(".")[0]))];
  const linkedText = new Set(links.map((l) => visible(l.text).toLowerCase()));
  const terms = [];
  const seen = new Set();
  for (const [re, kind] of [
    [/\*\*([^*\n]+)\*\*/g, "bold"],
    [/`([^`\n]+)`/g, "code"],
  ]) {
    const src = kind === "code" ? d.proseWithCode : d.prose;
    for (const m of src.matchAll(re)) {
      const t = visible(m[1]);
      const key = t.toLowerCase();
      const line = d.lineOf(m.index);
      const inLink = links.some(
        (l) => l.line === line && l.text.includes(m[1]),
      );
      if (seen.has(key) || inLink || t.split(" ").length > 4 || t.endsWith(":"))
        continue;
      seen.add(key);
      terms.push({ line, kind, term: t, linkedElsewhere: linkedText.has(key) });
    }
  }
  terms.sort((x, y) => x.line - y.line);
  const code = bl
    .filter(
      (b) =>
        b.type === "code" ||
        d.lines
          .slice(b.start - 1, b.end)
          .some((_, k) => d.kinds[b.start - 1 + k] === "fence"),
    )
    .map((b) => {
      const fl =
        d.lines
          .slice(b.start - 1, b.end)
          .findIndex((_, k) => d.kinds[b.start - 1 + k] === "fence") + b.start;
      let k = b.start - 2;
      while (k >= 0 && !d.lines[k].trim()) k--;
      return {
        start: b.start,
        end: b.end,
        lang:
          d.lines[fl - 1]
            .trim()
            .replace(/^[`~]+/, "")
            .split(/\s/)[0] || "(none)",
        wrapper: b.type.startsWith("<") ? b.type : null,
        caption: /^\s*>\s*`[^`]+`\s*$/.test(d.lines[k] ?? "")
          ? d.lines[k].trim()
          : null,
      };
    });
  const outline = heads.map((h, i) => {
    const next = heads.slice(i + 1).find((x) => x.level <= h.level);
    const end = (next ? next.line : d.lines.length + 1) - 1;
    const inSec = bl.filter((b) => b.start > h.line && b.end <= end);
    return {
      line: h.line,
      end,
      level: h.level,
      heading: h.text,
      words: inSec.reduce((s, b) => s + (b.type === "code" ? 0 : b.words), 0),
      elements: d.tags
        .filter((t) => t.line > h.line && t.line <= end)
        .map((t) => t.name),
      links: links.filter((l) => l.line > h.line && l.line <= end).length,
    };
  });
  const firstHead = heads[0]?.line ?? d.lines.length + 1;
  const introBlocks = bl.filter((b) => b.end < firstHead);
  if (introBlocks.length)
    outline.unshift({
      line: introBlocks[0].start,
      end: firstHead - 1,
      level: 0,
      heading: "(intro)",
      words: introBlocks.reduce((s, b) => s + b.words, 0),
      elements: d.tags.filter((t) => t.line < firstHead).map((t) => t.name),
      links: links.filter((l) => l.line < firstHead).length,
    });
  const res = {
    file,
    status: st,
    imports: imps,
    usedWithoutImport: used.filter((n) => !imported.has(n)),
    outline,
    blocks: bl,
    links,
    code,
    terms,
    unclosed: d.tags
      .filter((t) => t.unclosed)
      .map((t) => `${t.name} L${t.line}`),
  };
  if (a.json) return console.log(JSON.stringify(res, null, 1));
  const o = [
    `# post ${file}`,
    `status: ${st.status} (${st.pubField ?? "no date field"} ${st.pub ?? "-"} · today ${today()}) · updated: ${st.updatedField ? `${st.updatedField} ${st.updated}` : "none"}`,
    `date lines: ${st.dateLines.join(" | ") || "none"}`,
    `imports: ${imps.map((i) => `${i.names.join(", ")} ← "${i.from}"`).join(" · ") || "none"}`,
    `used without import (global or missing): ${res.usedWithoutImport.join(", ") || "-"}`,
  ];
  if (res.unclosed.length) o.push(`UNCLOSED tags: ${res.unclosed.join(", ")}`);
  o.push("", "## outline");
  for (const s of outline)
    o.push(
      `L${s.line}–${s.end} ${s.level ? `h${s.level}` : "  "} ${s.heading} · ${s.words}w · links ${s.links}${s.elements.length ? ` · ${s.elements.join(", ")}` : ""}`,
    );
  o.push("", "## blocks (start–end type #hash words)");
  for (const b of bl)
    o.push(
      `L${b.start}${b.end > b.start ? `–${b.end}` : ""} ${b.type} #${b.hash} ${b.words}w`,
    );
  o.push("", "## links");
  for (const l of links)
    o.push(
      `L${l.line} ${l.external ? "ext" : "int"} ${l.url} "${squash(l.text, 50)}" key ${l.key}`,
    );
  if (!links.length) o.push("none");
  o.push("", "## code blocks");
  for (const c of code)
    o.push(
      `L${c.start}–${c.end} ${c.lang}${c.wrapper ? ` in ${c.wrapper}` : ""}${c.caption ? ` · caption ${c.caption}` : " · no caption"}`,
    );
  if (!code.length) o.push("none");
  o.push("", "## unlinked terms (first mention: bold, inline code)");
  for (const t of terms)
    o.push(
      `L${t.line} ${t.kind} ${t.term}${t.linkedElsewhere ? " (linked elsewhere)" : ""}`,
    );
  console.log(o.join("\n"));
}

function range(r, n) {
  const [x, y] = r.split("-").map(Number);
  const a = Math.max(1, Math.min(x, y || x));
  return [a, Math.min(n, Math.max(x, y || x))];
}

function cmdShow(a) {
  const file = a._[0] ?? die("show needs <post-file>");
  const d = new Doc(file);
  const n = d.lines.length;
  let lo;
  let hi;
  if (a.lines) [lo, hi] = range(a.lines, n);
  else if (a.para) {
    const L = Number(a.para);
    const b = blocks(d).find((x) => x.start <= L && x.end >= L);
    if (!b) die(`L${L} is not inside a block`);
    [lo, hi] = [b.start, b.end];
  } else if (a.section) {
    const L = Number(a.section);
    const heads = d.headings();
    const h = headingBefore(heads, L);
    lo = h ? h.line : d.bodyStart + 1;
    const next = heads.find((x) => x.line > lo && (!h || x.level <= h.level));
    hi = (next ? next.line : n + 1) - 1;
    while (hi > lo && !d.lines[hi - 1].trim()) hi--;
    if (!h)
      while (lo < hi && ["import", "blank", "fm"].includes(d.kinds[lo - 1]))
        lo++;
  } else die("show needs --para, --section or --lines");
  const ctx = Number(a.context ?? 1);
  const marks = new Set(
    (a.mark ?? []).flatMap((r) => {
      const [x, y] = range(r, n);
      return Array.from({ length: y - x + 1 }, (_, k) => x + k);
    }),
  );
  const inserts = new Set((a["insert-after"] ?? []).map(Number));
  const clo = Math.max(1, lo - ctx);
  const chi = Math.min(n, hi + ctx);
  const w = String(chi).length;
  const h = headingBefore(d.headings(), lo);
  const out = [`L${lo}–${hi} · § ${h ? h.text : "(intro)"}`];
  if (inserts.has(clo - 1))
    out.push(`${" ".repeat(w + 2)}+ ┄┄ insert after L${clo - 1} ┄┄`);
  for (let i = clo; i <= chi; i++) {
    const side = i < lo || i > hi ? "┆" : "│";
    out.push(
      `${marks.has(i) ? "▸" : " "} ${String(i).padStart(w)} ${side} ${d.lines[i - 1]}`.trimEnd(),
    );
    if (inserts.has(i))
      out.push(`${" ".repeat(w + 2)}+ ┄┄ insert after L${i} ┄┄`);
  }
  console.log(out.join("\n"));
}

// insert-only check: every base line survives in order with identical visible text
function cmdVerify(a) {
  const [baseFile, postFile] = a._;
  if (!baseFile || !postFile) die("verify needs <base-file> <post-file>");
  const A = new Doc(baseFile);
  const B = new Doc(postFile);
  const bad = [];
  const notes = [];
  // frontmatter: only the updated-date line may be added or changed
  const updRe = new RegExp(`^(${UPDATED_FIELDS.join("|")}):`);
  const fa = A.fmLines.filter((l) => !updRe.test(l));
  const fb = B.fmLines.filter((l) => !updRe.test(l));
  if (fa.join("\n") !== fb.join("\n"))
    bad.push("frontmatter changed beyond the updated-date line");
  const ua = A.fmLines.find((l) => updRe.test(l));
  const ub = B.fmLines.find((l) => updRe.test(l));
  if (ua && !ub) bad.push(`frontmatter: ${ua.trim()} removed`);
  if (ua !== ub)
    notes.push(
      `updated date: ${ua?.trim() ?? "none"} → ${ub?.trim() ?? "none"}`,
    );
  // imports: every base import survives with the same or more names; a .md post gains none
  const md = /\.md$/i.test(postFile);
  const added = md ? (m) => bad.push(`.md post: ${m}`) : (m) => notes.push(m);
  const ia = A.imports();
  const ib = B.imports();
  for (const i of ia) {
    const j = ib.find(
      (x) => x.from === i.from && i.names.every((n) => x.names.includes(n)),
    );
    if (!j)
      bad.push(`import from "${i.from}" lost names or was removed: ${i.text}`);
    else if (j.names.length > i.names.length)
      added(
        `import "${i.from}" + ${j.names.filter((n) => !i.names.includes(n)).join(", ")}`,
      );
  }
  for (const j of ib)
    if (!ia.some((i) => i.from === j.from)) added(`new import: ${j.text}`);
  // body: LCS on visible text
  const body = (d) =>
    d.lines
      .map((l, i) => ({ n: i + 1, raw: l, vis: visible(l) }))
      .filter((x) => x.n > d.bodyStart && d.kinds[x.n - 1] !== "import");
  const x = body(A);
  const y = body(B);
  const W = y.length + 1;
  const L = new Uint32Array((x.length + 1) * W);
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      L[i * W + j] =
        x[i].vis === y[j].vis
          ? L[(i + 1) * W + j + 1] + 1
          : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
  const matched = new Set();
  const runs = [];
  let i = 0;
  let j = 0;
  let markup = 0;
  const pushIns = (n) => {
    const r = runs.at(-1);
    if (r && r[1] === n - 1) r[1] = n;
    else runs.push([n, n]);
  };
  while (i < x.length && j < y.length) {
    if (x[i].vis === y[j].vis) {
      matched.add(j);
      if (x[i].raw !== y[j].raw) {
        const la = [...x[i].raw.matchAll(LINK)].map((m) => m[0]);
        const lb = [...y[j].raw.matchAll(LINK)].map((m) => m[0]);
        if (!la.every((l) => lb.includes(l)))
          bad.push(
            `L${y[j].n} existing link changed: base L${x[i].n} "${squash(x[i].raw, 100)}"`,
          );
        else if (x[i].raw.replace(LINK, "$1") !== y[j].raw.replace(LINK, "$1"))
          bad.push(
            `L${y[j].n} text around links changed (whitespace or markup): base L${x[i].n}`,
          );
        else {
          markup++;
          notes.push(
            `L${y[j].n} link markup +${lb.length - la.length}: ${lb.filter((l) => !la.includes(l)).join(" ")}`,
          );
        }
      }
      i++;
      j++;
    } else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) {
      bad.push(
        `base L${x[i].n} deleted or changed: "${squash(x[i].raw, 100)}"`,
      );
      i++;
    } else {
      pushIns(y[j].n);
      j++;
    }
  }
  for (; i < x.length; i++)
    bad.push(`base L${x[i].n} deleted or changed: "${squash(x[i].raw, 100)}"`);
  for (; j < y.length; j++) pushIns(y[j].n);
  // inserted runs must not glue onto neighbouring text
  for (const [s, e] of runs) {
    const before = B.lines[s - 2];
    const after = B.lines[e];
    const first = B.lines[s - 1];
    const last = B.lines[e - 1];
    if (first.trim() && before?.trim() && !/^\s*>\s*`[^`]+`\s*$/.test(before))
      notes.push(
        `WARN L${s}: inserted text directly after a non-blank line (L${s - 1})`,
      );
    if (last.trim() && after?.trim() && !/^\s*>\s*`[^`]+`\s*$/.test(last))
      notes.push(
        `WARN L${e}: inserted text directly before a non-blank line (L${e + 1})`,
      );
  }
  // component tags balanced; every used component imported or already global in the base
  for (const t of B.tags.filter((t) => t.unclosed))
    bad.push(`L${t.line} <${t.name}> not closed`);
  const globals = new Set(
    A.tags
      .map((t) => t.name.split(".")[0])
      .filter((n) => !A.imports().some((i) => i.names.includes(n))),
  );
  const importedB = new Set(ib.flatMap((i) => i.names));
  for (const n of new Set(B.tags.map((t) => t.name.split(".")[0])))
    if (!importedB.has(n) && !globals.has(n))
      bad.push(`<${n}> used but not imported`);
  if (md) {
    const count = (d) =>
      d.tags.reduce(
        (m, t) => m.set(t.name, (m.get(t.name) ?? 0) + 1),
        new Map(),
      );
    const ca = count(A);
    for (const [n, k] of count(B))
      if (k > (ca.get(n) ?? 0))
        bad.push(`.md post: <${n}> added (${k - (ca.get(n) ?? 0)})`);
  }
  const res = {
    ok: bad.length === 0,
    inserted: runs.map(([s, e]) => (s === e ? `L${s}` : `L${s}–${e}`)),
    markupLines: markup,
    violations: bad,
    notes,
  };
  if (a.json) console.log(JSON.stringify(res, null, 1));
  else {
    console.log(
      `verify ${res.ok ? "OK" : "FAILED"} · inserted ${runs.reduce((s, [p, q]) => s + q - p + 1, 0)} lines in ${runs.length} runs (${res.inserted.join(", ") || "-"}) · link markup ${markup} lines`,
    );
    for (const v of bad) console.log(`✗ ${v}`);
    for (const nt of notes) console.log(`· ${nt}`);
  }
  process.exit(res.ok ? 0 : 1);
}

async function cmdLinks(a) {
  if (!a._.length) die("links needs <url>…");
  const one = async (url) => {
    try {
      const r = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; blog-enhancer link check)",
          accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        },
      });
      let title = "";
      const type = (r.headers.get("content-type") ?? "").split(";")[0];
      if (type.includes("html")) {
        const body = (await r.text()).slice(0, 300000);
        title = squash(
          (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(body)?.[1] ?? "")
            .replace(/&amp;/g, "&")
            .replace(/&#39;|&apos;/g, "'")
            .replace(/&quot;/g, '"'),
          120,
        );
      } else await r.body?.cancel();
      return { url, status: r.status, final: r.url, type, title };
    } catch (e) {
      return {
        url,
        status: "ERR",
        final: null,
        type: null,
        title: squash(e.cause?.code ?? e.name),
      };
    }
  };
  const res = [];
  const queue = [...a._];
  await Promise.all(
    Array.from({ length: Math.min(6, queue.length) }, async () => {
      while (queue.length) res.push(await one(queue.shift()));
    }),
  );
  const order = new Map(a._.map((u, k) => [u, k]));
  res.sort((p, q) => order.get(p.url) - order.get(q.url));
  if (a.json) return console.log(JSON.stringify(res, null, 1));
  for (const r of res)
    console.log(
      `${r.status} ${r.url}${r.final && r.final !== r.url ? ` → ${r.final}` : ""}${r.type ? ` · ${r.type}` : ""}${r.title ? ` · "${r.title}"` : ""}`,
    );
}

// web search via DuckDuckGo's HTML endpoint
async function cmdSearch(a) {
  const q = a._.join(" ").trim() || die("search needs <query>");
  const r = await fetch(
    `${process.env.ENHANCE_SEARCH_URL ?? "https://html.duckduckgo.com/html/"}?q=${encodeURIComponent(q)}`,
    {
      signal: AbortSignal.timeout(20000),
      headers: { "user-agent": "Mozilla/5.0" },
    },
  );
  const html = await r.text();
  const out = [];
  for (const m of html.matchAll(
    /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g,
  )) {
    const u = /[?&]uddg=([^&]+)/.exec(m[1].replace(/&amp;/g, "&"));
    const url = u ? decodeURIComponent(u[1]) : m[1];
    if (/duckduckgo\.com\/y\.js|[?&]ad_domain=/.test(url)) continue;
    out.push({
      url,
      title: squash(
        m[2]
          .replace(/<[^>]+>/g, "")
          .replace(/&amp;/g, "&")
          .replace(/&#x27;|&#39;/g, "'")
          .replace(/&quot;/g, '"'),
      ),
    });
    if (out.length >= Number(a.n ?? 10)) break;
  }
  if (a.json) return console.log(JSON.stringify(out, null, 1));
  console.log(
    out.length
      ? out.map((x) => `${x.url} · ${x.title}`).join("\n")
      : `no results (HTTP ${r.status})`,
  );
}

// register.json: the lookup index, rebuilt by `index` from the record documents.
// index.md: a human summary of the same data: counts, open questions, pending proposals, house-rule counts.
const REGISTER = "register.json";

// the register as written by `index`; null when absent (the caller goes on with the item absent)
function readRegister(root) {
  const f = path.join(root, REGISTER);
  if (!fs.existsSync(f)) return null;
  try {
    return JSON.parse(read(f));
  } catch (e) {
    process.stderr.write(
      `${f} is not JSON (${e.message}); rebuild it with \`index\`\n`,
    );
    process.exit(1);
  }
}

function cmdIndex(a) {
  const root = a._[0] ?? die("index needs <records-root>");
  const mdIn = (dir) =>
    fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .filter((f) => f.endsWith(".md"))
          .sort()
          .map((f) => path.join(dir, f))
      : [];
  const recOf = (f) => {
    const text = read(f);
    const fm = parseFm(splitFm(text.split("\n"))[0]);
    return {
      ...fm,
      id:
        fm.id ??
        /^([A-Z]+-[0-9a-z]+)/.exec(path.basename(f))?.[1] ??
        path.basename(f, ".md"),
      file: path.relative(root, f),
      body: text,
    };
  };
  const plain = (rec) => {
    const row = { ...rec };
    delete row.body;
    return row;
  };
  const list = (v) =>
    []
      .concat(v ?? [])
      .map(String)
      .filter(Boolean);
  const byDate = (x, y) =>
    String(x.date ?? "").localeCompare(String(y.date ?? ""));
  const els = mdIn(path.join(root, "elements")).map(recOf);
  const postsDir = path.join(root, "posts");
  const postKeys = fs.existsSync(postsDir)
    ? fs
        .readdirSync(postsDir)
        .filter((f) => fs.statSync(path.join(postsDir, f)).isDirectory())
        .sort()
    : [];
  const statuses = ["proposed", "applied", "rejected", "parked", "withdrawn"];
  const total = Object.fromEntries(statuses.map((s) => [s, 0]));
  const hist = new Map();
  const proposals = [];
  const questions = [];
  for (const post of postKeys) {
    const files = mdIn(path.join(postsDir, post));
    const ens = files
      .filter((f) => path.basename(f).startsWith("EN-"))
      .map(recOf)
      .filter((e) => {
        const missing = ["kind", "element", "status"].filter((k) => !e[k]);
        if (missing.length)
          process.stderr.write(
            `index: skipped ${e.file} (no ${missing.join(", ")})\n`,
          );
        return !missing.length;
      });
    const eqs = files
      .filter((f) => path.basename(f).startsWith("EQ-"))
      .map(recOf);
    for (const s of statuses)
      total[s] += ens.filter((e) => e.status === s).length;
    for (const e of ens) {
      proposals.push({ ...plain(e), key: `${post}/${e.id}`, post_key: post });
      const k = `${e.kind}|${e.element}`;
      const h = hist.get(k) ?? {
        key: k,
        kind: e.kind,
        element: e.element,
        applied: 0,
        rejected: 0,
        parked: 0,
        variant_a: 0,
        variant_b: 0,
      };
      if (e.status in h) h[e.status]++;
      if (e.status === "applied" && (e.variant === "a" || e.variant === "b"))
        h[`variant_${e.variant}`]++;
      hist.set(k, h);
    }
    for (const q of eqs)
      questions.push({
        ...plain(q),
        key: `${post}/${q.id}`,
        post_key: post,
        question: /^question:\s*(.*)$/m.exec(q.body)?.[1] ?? "",
      });
  }
  const hrs = mdIn(path.join(root, "house-rules"))
    .map(recOf)
    .filter((h) => String(h.id).startsWith("HR-"))
    .sort(byDate);
  const elements = els.map(plain);
  const pending = proposals.filter(
    (e) => e.status === "proposed" && list(e.pending).length,
  );
  const open = questions.filter((q) => q.status === "open");
  const hrFinal = hrs.filter((h) => h.status === "final").length;
  const hrWithdrawn = hrs.filter((h) => h.status === "withdrawn").length;
  const register = {
    updated: today(),
    elements,
    proposals,
    questions,
    house_rules: hrs.map(plain),
    history: [...hist.values()],
  };
  const counts = {
    elements: elements.length,
    posts: postKeys.length,
    ...total,
    pending: pending.length,
    open_questions: open.length,
    house_rules: hrFinal,
  };
  const md = [
    "---",
    `updated: ${today()}`,
    `counts: {${Object.entries(counts)
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ")}}`,
    "---",
    "# blog-enhancer records",
    "",
    "Generated by `enhance.mjs index` from the record files; never edit. Lookups go through `register.json` (`query.mjs`): `elements`, `proposals`, `questions`, `house_rules`, `history`.",
    "",
    "## Open questions",
    "",
    ...(open.length
      ? open
          .sort(byDate)
          .map(
            (q) =>
              `- ${q.key} · upstream ${q.upstream ?? "none"} · blocks ${list(q.blocks).join(", ") || "none"} · ${squash(q.question, 160)}`,
          )
      : ["none"]),
    "",
    "## Pending proposals",
    "",
    ...(pending.length
      ? pending
          .sort(byDate)
          .map(
            (e) =>
              `- ${e.key} · ${e.kind} · ${e.element} · waits on ${list(e.pending).join(", ")}`,
          )
      : ["none"]),
    "",
    "## House rules",
    "",
    `${hrFinal} final · ${hrWithdrawn} withdrawn`,
    "",
  ].join("\n");
  if (a.print) return process.stdout.write(md);
  fs.mkdirSync(root, { recursive: true });
  const reg = path.join(root, REGISTER);
  const temp = `${reg}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(register, null, 2)}\n`);
  fs.renameSync(temp, reg);
  fs.writeFileSync(path.join(root, "index.md"), md);
  console.log(
    `wrote ${reg} and ${path.join(root, "index.md")} · ${elements.length} elements · ${postKeys.length} posts · ${pending.length} pending proposals · ${open.length} open questions · ${hrFinal} house rules`,
  );
}

// ---------- main ----------

const [cmd, ...rest] = process.argv.slice(2);
const specs = {
  init: {},
  elements: { "components-dir": "list", catalog: "value", json: "bool" },
  posts: { json: "bool" },
  post: { json: "bool" },
  show: {
    para: "value",
    section: "value",
    lines: "value",
    mark: "list",
    "insert-after": "list",
    context: "value",
  },
  verify: { json: "bool" },
  links: { json: "bool" },
  search: { n: "value", json: "bool" },
  index: { print: "bool" },
};
const cmds = {
  init: cmdInit,
  elements: cmdElements,
  posts: cmdPosts,
  post: cmdPost,
  show: cmdShow,
  verify: cmdVerify,
  links: cmdLinks,
  search: cmdSearch,
  index: cmdIndex,
};
if (!cmds[cmd]) die(cmd ? `unknown command ${cmd}` : "missing command");
await cmds[cmd](args(rest, specs[cmd]));
