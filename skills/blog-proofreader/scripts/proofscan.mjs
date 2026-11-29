#!/usr/bin/env node
// proofscan.mjs: deterministic helpers for proofreading Astro MDX posts, notes and .astro pages. Node 22+, no dependencies.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const USAGE = `usage: node proofscan.mjs <command> <post> [options]   post: .mdx/.md post or note, or an .astro page/component
  scan <post> [--blog-dir DIR] [--json]          status, outline, frontmatter text, text props, mechanical evidence, casing, conventions vs siblings
  show <post> (--para L | --section L | --lines A-B | --around L,L,…) [--context N] [--mark A-B]…   numbered lines; ▸ changes, ┆ context
  diff <post> < fixes.json                       validate every fix, one word-diff line each: [-old-]{+new+}
  apply <post> [--ids ID,ID] < fixes.json        validate the picked fixes, write them as exact replacements; all-or-nothing
  snap <post>                                    copy the post to <tmpdir>/blog-proofreader/, print the copy's path
  check <post> --orig COPY                       protected text identical to the copy, updatedDate change, changed tokens per line
  stamp <post> --date YYYY-MM-DD [--field NAME]  set the updated-date line, else insert it after the date line (field updatedDate); mirrors its format
  log <decisions.md> < row.json                  append one decision row; creates the file from its template when absent
row.json: {"date":"YYYY-MM-DD","post":"<slug>","item":"<category> L<a>–L<b>","pick":"applied A","answer":"<verbatim>","scores":{…}|null}
fixes.json: [{"id":"PR-01","code":"SP","line":41,"old":"recieve","new":"receive","why":"…"}]; old: verbatim, one match starting on line
codes: SP PU CAP SVA PAA FRAG RUN MOD HOM PREP ART TENSE WORD FMT TONE · exit: 0 ok, 1 ERROR or protected-text difference, 2 usage`;

const POST_EXT = [".mdx", ".md"];
const CODES = [
  "SP",
  "PU",
  "CAP",
  "SVA",
  "PAA",
  "FRAG",
  "RUN",
  "MOD",
  "HOM",
  "PREP",
  "ART",
  "TENSE",
  "WORD",
  "FMT",
  "TONE",
];
const DATE_FIELDS = ["pubDate", "date", "publishDate", "published", "pubdate"];
const UPDATED_FIELDS = [
  "updatedDate",
  "updated",
  "lastModified",
  "modified",
  "updatedAt",
];
const DATE_FMTS = [
  "%Y-%m-%d",
  "%Y/%m/%d",
  "%b %d %Y",
  "%B %d %Y",
  "%b %d, %Y",
  "%B %d, %Y",
  "%d %b %Y",
  "%d %B %Y",
];

// Unicode-aware whitespace, word, letter, alphanumeric and digit classes
const WSC = String.raw`\t\n\v\f\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000`;
const S = `[${WSC}]`;
const NS = `[^${WSC}]`;
const WC = String.raw`\p{L}\p{N}_`;
const W = `[${WC}]`;
const L = String.raw`[\p{L}\p{Nl}\p{No}]`;
const AN = String.raw`[\p{L}\p{N}]`;
const D = String.raw`\p{Nd}`;
const re = (src, flags = "") => new RegExp(src, `${flags}u`);

const TEXT_KEY = re(
  String.raw`(?:^|[a-z_-])(title|subtitle|description|synopsis|sypnosis|summary|excerpt|tldr|lede|abstract|intro|caption|alt|label)$`,
  "i",
);
const TEXT_ATTR = re(
  String.raw`^(alt|title|caption|label|description|summary|heading|subtitle|text|aria-label|placeholder|quote|excerpt|note)$|(Title|Description|Caption|Alt|Label|Text)$`,
);
const PROT_ATTR = re(
  String.raw`^(class|style|href|src|srcset|sizes|id|slot|for|name|type|rel|target|role|value|action|method|lang|loading|decoding|fetchpriority|width|height|variant|size|color|theme|as|icon|key|ref|is|charset|media|xmlns|viewBox|fill|stroke|d|points|transform|download|hreflang|autocomplete|inputmode|pattern|min|max|step|tabindex|crossorigin|integrity|referrerpolicy|sandbox|allow|colspan|rowspan|span|dir|align|layout)$|^(data-|client:|set:|is:|transition:|class:|define:|aria-(?!label$|description$|roledescription$|placeholder$|valuetext$))|(Url|URL|Href|Src|Id|Class|Classes|Icon|Path|Slug|Ref|Key)$`,
);
const PROT_KEY = re(
  String.raw`^(href|src|srcset|url|link|to|path|slug|id|class|className|classes|style|icon|type|rel|target|method|key|lang|locale|format|variant|size|color|theme|as|component|layout|import|env|file|image|img|ref|width|height|loading|role|for|action)$|(Url|URL|Href|Src|Id|Path|Slug|Class|Classes|Icon|Image|Img|Ref|Key)$`,
);
const FILE_EXT = re(
  String.raw`^[${WC}@./-]+\.(?:astro|mdx?|[jt]sx?|json|css|scss|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|xml|txt|html?|ya?ml|mjs|cjs)$`,
  "i",
);
const URL_START = re(
  String.raw`^(?:[a-z][a-z0-9+.-]*:${NS}|\.{0,2}/|[@~]/|#|//)`,
  "i",
);
const JS_VALUE_KW = new Set(
  "return typeof instanceof in of case delete void throw new else do yield await".split(
    " ",
  ),
);
const JS_DECL = new Set(["const", "let", "var"]);
const JS_REGEX = re(
  String.raw`/(?:\\[^\n]|\[(?:\\[^\n]|[^\]\n])*\]|[^/\\\[\n])+/[a-z]*`,
  "y",
);
const JS_TOKEN = re(
  String.raw`[A-Za-z_$][${WC}$]*|${D}[${WC}.]*|[=<>!+\-*/&|?%^~]+`,
  "y",
);
const ATTR_NAME = re(String.raw`[^${WSC}=/>{}"']+`, "y");
const MDX_ATTR = re(
  String.raw`([A-Za-z_:][${WC}:.-]*)${S}*=${S}*("([^"]*)"|'([^']*)')`,
  "g",
);
const FENCE = re(String.raw`^${S}*(\x60\x60\x60+|~~~+)`);
const TAG_START = re(String.raw`<(/?)([A-Za-z][${WC}.:-]*)`, "g");
const LIST_ITEM = re(String.raw`^(${S}*(?:[-*+]|${D}+[.)])${S}+)`);
const WORD = re(String.raw`${L}${AN}*(?:['’]${L}+)*`, "g");
const TOKEN = re(String.raw`${AN}+(?:['’]${AN}+)*|[^${WC}${WSC}]`, "g");
const DIFF_TOKEN = re(
  String.raw`${S}+|${AN}+(?:['’]${AN}+)*|[^${WC}${WSC}]`,
  "g",
);
const FM_KEY = re(
  String.raw`^(${S}*(?:-${S}+)?)([A-Za-z_][${WC}-]*)(${S}*:[ \t]*)([^\n]*)$`,
);
const P = "\x01";
const EN_STOP = new Set(
  "the a an and or but of to in on at for with is are was were be it this that we i you".split(
    " ",
  ),
);
const MINOR = new Set(
  "a an the and but or nor for so yet as at by in of off on per to up via vs with from into onto over than that if not".split(
    " ",
  ),
);
const TRANSITION = new Set(
  (
    "however so then now yes no well also first second third finally still sadly luckily honestly today later again anyway instead meanwhile " +
    "otherwise besides thus therefore sure okay ok oh and but plus also next sometimes"
  ).split(" "),
);

// ---------- string helpers ----------

const SPACE = re(`^${S}$`);
const SPACES = re(`^${S}+$`);
const WS_RUN = re(`${S}+`);
const isSpace = (c) => SPACE.test(c);
const isSpaces = (s) => SPACES.test(s);
const inSet = (c, chars) =>
  chars === undefined ? isSpace(c) : chars.includes(c);
const lstrip = (s, chars) => {
  let i = 0;
  while (i < s.length && inSet(s[i], chars)) i += 1;
  return s.slice(i);
};
const rstrip = (s, chars) => {
  let j = s.length;
  while (j > 0 && inSet(s[j - 1], chars)) j -= 1;
  return s.slice(0, j);
};
const strip = (s, chars) => lstrip(rstrip(s, chars), chars);
const splitWs = (s) => s.split(WS_RUN).filter((x) => x !== "");
const cps = (s) => Array.from(s);
const cut = (s, n) => cps(s).slice(0, n).join("");
const firstCp = (s) => cps(s)[0] ?? "";
const UPPER = /\p{Uppercase}/u;
const LOWER = /\p{Lowercase}/u;
const TITLE = /\p{Lt}/u;
const cased = (s, yes, no) => {
  let found = false;
  for (const c of s) {
    if (no.test(c) || TITLE.test(c)) return false;
    if (yes.test(c)) found = true;
  }
  return found;
};
const isUpper = (s) => cased(s, UPPER, LOWER);
const isLower = (s) => cased(s, LOWER, UPPER);
const isAlpha = (s) => /^\p{L}+$/u.test(s);
const count = (s, sub) => s.split(sub).length - 1;
const NONPRINT = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u;
const ESCAPES = { "\\": "\\\\", "\t": "\\t", "\n": "\\n", "\r": "\\r" };
const hexEscape = (n) => {
  if (n < 0x100) return `\\x${n.toString(16).padStart(2, "0")}`;
  if (n < 0x10000) return `\\u${n.toString(16).padStart(4, "0")}`;
  return `\\U${n.toString(16).padStart(8, "0")}`;
};
const repr = (s) => {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const c of s) {
    if (c === q) out += `\\${c}`;
    else if (ESCAPES[c]) out += ESCAPES[c];
    else if (c !== " " && NONPRINT.test(c)) out += hexEscape(c.codePointAt(0));
    else out += c;
  }
  return out + q;
};
const pyStr = (v) => {
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  return typeof v === "string" ? v : JSON.stringify(v);
};
const pyRound = (x) => {
  const f = Math.floor(x);
  const d = x - f;
  if (d !== 0.5) return d > 0.5 ? f + 1 : f;
  return f % 2 === 0 ? f : f + 1;
};
const fixed1 = (x) => {
  const q = x * 4;
  if (!Number.isInteger(q) || q % 2 === 0) return x.toFixed(1);
  const lo = Math.floor(x * 10);
  return ((lo % 2 === 0 ? lo : lo + 1) / 10).toFixed(1);
};
const signed = (n) => (n < 0 ? `${n}` : `+${n}`);
const find = (s, sub, start, end) => {
  const k = s.indexOf(sub, start);
  return k === -1 || k + sub.length > end ? -1 : k;
};
const bisectRight = (arr, x) => {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (x < arr[mid]) hi = mid;
    else lo = mid + 1;
  }
  return lo;
};
const stableDesc = (entries) =>
  entries
    .map((e, i) => [e, i])
    .sort((a, b) => b[0][1] - a[0][1] || a[1] - b[1])
    .map((x) => x[0]);
const mostCommon = (counter, n) =>
  stableDesc([...counter.entries()]).slice(0, n);
const bucket = (map, key, make) => {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
};
const splitext = (p) => {
  const base = path.basename(p);
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || strip(base.slice(0, dot), ".") === "") return [p, ""];
  return [p.slice(0, p.length - base.length + dot), base.slice(dot)];
};

class Fail extends Error {}
const attempt = (fn, fallback) => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};
class Usage extends Error {}

// ---------- dates ----------

const pad = (n, w = 2) => `${n}`.padStart(w, "0");
const isLeap = (y) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const monthDays = (y, m) =>
  [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
const mkDate = (y, m, d) =>
  y >= 1 && m >= 1 && m <= 12 && d >= 1 && d <= monthDays(y, m)
    ? { y, m, d }
    : null;
const iso = (x) => `${pad(x.y, 4)}-${pad(x.m)}-${pad(x.d)}`;
const utc = (y, m, d) => {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  return t;
};
const weekDate = (y, w, wd) => {
  const jan1 = utc(y, 1, 1).getUTCDay();
  const weeks = jan1 === 4 || (jan1 === 3 && isLeap(y)) ? 53 : 52;
  if (y < 1 || w < 1 || w > weeks || wd < 1 || wd > 7) return null;
  const jan4 = utc(y, 1, 4);
  const t = new Date(
    jan4.getTime() +
      ((w - 1) * 7 + wd - 1 - ((jan4.getUTCDay() + 6) % 7)) * 86400000,
  );
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
const fromIso = (s) => {
  let m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(s);
  if (m && (s.length === 10) === s.includes("-"))
    return mkDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{4})(-?)W(\d{2})(?:(-?)([0-9]))?$/.exec(s);
  if (m && (m[5] === undefined || m[4] === m[2]))
    return weekDate(Number(m[1]), Number(m[3]), Number(m[5] ?? 1));
  return null;
};
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MON = MONTHS.map((x) => x.slice(0, 3));
const byLen = (xs) => [...xs].sort((a, b) => b.length - a.length).join("|");
const STRP = {
  "%Y": "([0-9]{4})",
  "%m": "(1[0-2]|0[1-9]|[1-9])",
  "%d": "(3[01]|[12][0-9]|0[1-9]|[1-9]| [1-9])",
  "%b": `(${byLen(MON)})`,
  "%B": `(${byLen(MONTHS)})`,
};
const strptime = (s, fmt) => {
  const parts = fmt.split(/(%[YmdbB])/).filter((x) => x !== "");
  const src = parts
    .map(
      (x) =>
        STRP[x] ??
        x.replace(/[.^$*+?()[\]{}|\\]/g, "\\$&").replace(/\s+/g, `${S}+`),
    )
    .join("");
  const m = re(src, "iy").exec(s);
  if (!m || m[0].length !== s.length) return null;
  const v = {};
  parts.filter((x) => STRP[x]).forEach((x, i) => (v[x] = m[i + 1]));
  const name = (v["%b"] ?? v["%B"] ?? "").toLowerCase();
  const month = v["%m"]
    ? Number(v["%m"])
    : ([...MON, ...MONTHS].findIndex((x) => x.toLowerCase() === name) % 12) + 1;
  return mkDate(Number(v["%Y"]), month, Number(strip(v["%d"])));
};
const strftime = (x, fmt) =>
  fmt.replace(
    /%[YmdbB]/g,
    (k) =>
      ({
        "%Y": pad(x.y, 4),
        "%m": pad(x.m),
        "%d": pad(x.d),
        "%b": MON[x.m - 1],
        "%B": MONTHS[x.m - 1],
      })[k],
  );
const parseDate = (v) => {
  const t = strip(strip(pyStr(v)), "'\"");
  const d = fromIso(t.slice(0, 10));
  if (d) return d;
  for (const f of DATE_FMTS) {
    const x = strptime(t, f);
    if (x) return x;
  }
  return null;
};

// ---------- US/UK spelling pairs ----------

const IZE_STEMS = (
  "organ real recogn optim priorit custom minim maxim normal serial initial summar apolog util standard synchron visual emphas categor final " +
  "author memor critic capital character special general central local modern neutral stabil symbol harmon familiar token parameter container " +
  "virtual sanit legal personal item global vector random anonym monet patron mobil energ"
).split(" ");
const OUR =
  "color behavior favor honor labor neighbor flavor humor rumor harbor endeavor vapor armor savior parlor valor vigor".split(
    " ",
  );
const RE_PAIRS = [
  ["center", "centre"],
  ["theater", "theatre"],
  ["fiber", "fibre"],
  ["liter", "litre"],
  ["caliber", "calibre"],
  ["somber", "sombre"],
  ["luster", "lustre"],
  ["maneuver", "manoeuvre"],
];
const PAIRS = [
  ["defense", "defence"],
  ["offense", "offence"],
  ["gray", "grey"],
  ["catalog", "catalogue"],
  ["analog", "analogue"],
  ["analyze", "analyse"],
  ["analyzed", "analysed"],
  ["analyzing", "analysing"],
  ["analyzer", "analyser"],
  ["paralyze", "paralyse"],
  ["catalyze", "catalyse"],
  ["judgment", "judgement"],
  ["acknowledgment", "acknowledgement"],
  ["aging", "ageing"],
  ["fulfill", "fulfil"],
  ["fulfillment", "fulfilment"],
  ["enroll", "enrol"],
  ["enrollment", "enrolment"],
  ["installment", "instalment"],
  ["skillful", "skilful"],
  ["willful", "wilful"],
  ["aluminum", "aluminium"],
  ["mold", "mould"],
  ["smolder", "smoulder"],
  ["artifact", "artefact"],
  ["cozy", "cosy"],
  ["mustache", "moustache"],
  ["jewelry", "jewellery"],
  ["airplane", "aeroplane"],
  ["plow", "plough"],
  ["pajamas", "pyjamas"],
  ["math", "maths"],
  ["percent", "per cent"],
  ["counselor", "counsellor"],
  ["woolen", "woollen"],
];
const LL =
  "travel cancel label model signal fuel level total marvel tunnel funnel channel dial".split(
    " ",
  );

const VARIANTS = (() => {
  const m = new Map();
  const add = (us, uk) => {
    if (!m.has(us)) m.set(us, "US");
    if (!m.has(uk)) m.set(uk, "UK");
  };
  for (const s of IZE_STEMS)
    for (const suf of ["e", "es", "ed", "ing", "ation", "ations", "er", "ers"])
      add(`${s}iz${suf}`, `${s}is${suf}`);
  for (const b of OUR) {
    const uk = `${b.slice(0, -2)}our`;
    for (const suf of [
      "",
      "s",
      "ed",
      "ing",
      "ful",
      "less",
      "ite",
      "ites",
      "able",
      "ably",
    ])
      add(b + suf, uk + suf);
  }
  for (const [us, uk] of RE_PAIRS) {
    const forms = [
      [us, uk],
      [`${us}s`, `${uk}s`],
      [`${us}ed`, `${uk.slice(0, -1)}ed`],
      [`${us}ing`, `${uk.slice(0, -1)}ing`],
    ];
    for (const [a, b] of forms) add(a, b);
  }
  for (const [us, uk] of PAIRS) {
    add(us, uk);
    if (!(us + uk).includes(" ")) add(`${us}s`, `${uk}s`);
  }
  for (const b of LL)
    for (const suf of ["ed", "ing", "er", "ers"]) add(b + suf, `${b}l${suf}`);
  return m;
})();

// ---------- parsing ----------

const splitFm = (lines) => {
  if (strip(lines[0]) === "---") {
    for (let i = 1; i < lines.length; i += 1)
      if (strip(lines[i]) === "---") return [lines.slice(1, i), i + 1];
  }
  return [[], 0];
};

const parseFm = (fmLines) => {
  const d = new Map();
  for (const ln of fmLines) {
    const m = re(String.raw`^([A-Za-z_][${WC}-]*):${S}*([^\n]*)$`).exec(ln);
    if (!m) continue;
    let v = strip(m[2]);
    if (v.length >= 2 && v[0] === v.at(-1) && "'\"".includes(v[0]))
      v = v.slice(1, -1);
    if (v === "true") d.set(m[1], true);
    else d.set(m[1], v === "false" ? false : v);
  }
  return d;
};

const classify = (lines, start) => {
  const kinds = lines.map(() => "fm");
  let fence = null;
  let inImport = false;
  for (let i = start; i < lines.length; i += 1) {
    const ln = lines[i];
    const s = strip(ln);
    if (fence) {
      kinds[i] = "code";
      if (s.startsWith(fence) && strip(s, "`~") === "") fence = null;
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
      if (re(String.raw`from${S}+['"]`).test(s)) inImport = false;
      continue;
    }
    if (re(String.raw`^(import|export)${S}`).test(ln)) {
      kinds[i] = "import";
      if (
        ln.startsWith("import") &&
        !re(String.raw`from${S}+['"]|^import${S}+['"]`).test(s)
      )
        inImport = true;
      continue;
    }
    if (!s) kinds[i] = "blank";
    else kinds[i] = re(String.raw`^#{1,6}${S}`).test(s) ? "heading" : "text";
  }
  return kinds;
};

const scanTags = (s) => {
  const out = [];
  const tagRe = new RegExp(TAG_START);
  let pos = 0;
  for (;;) {
    tagRe.lastIndex = pos;
    const m = tagRe.exec(s);
    if (!m) return out;
    const mEnd = m.index + m[0].length;
    pos = mEnd;
    let i = mEnd;
    let depth = 0;
    let q = null;
    let ok = false;
    const limit = Math.min(s.length, mEnd + 4000);
    while (i < limit) {
      const c = s[i];
      if (q) {
        if (c === q && s[i - 1] !== "\\") q = null;
      } else if (c === '"' || c === "'" || c === "`") {
        if (depth === 0 && !re(`=${S}*$`).test(s.slice(mEnd, i))) break;
        q = c;
      } else if (c === "{") depth += 1;
      else if (c === "}") depth = Math.max(0, depth - 1);
      else if (c === ">" && depth === 0) {
        ok = true;
        break;
      } else if (c === "<" && depth === 0) break;
      i += 1;
    }
    const attrs = s.slice(mEnd, i);
    if (!ok || (attrs && !(isSpace(attrs[0]) || attrs[0] === "/"))) continue;
    pos = i + 1;
    out.push([m.index, i + 1, m[2]]);
  }
};

const copyLike = (s) => {
  const t = strip(s);
  if (!re(L).test(t)) return false;
  const toks = splitWs(t);
  if (toks.length === 1) {
    if (
      URL_START.test(t) ||
      t.includes("/") ||
      t.includes("\\") ||
      FILE_EXT.test(t)
    )
      return false;
    if (
      t.includes("_") ||
      /^[a-z]+[A-Z]/.test(t) ||
      re(`${W}\\.${W}`).test(t) ||
      (isUpper(t) && cps(t).length > 1)
    )
      return false;
    return !(/[-:[]/.test(t) && isLower(firstCp(t)));
  }
  const special = toks.filter(
    (x) =>
      re(String.raw`[-:\[/]|${D}`).test(x) &&
      /^[a-z0-9:[\]/._%!#()-]+$/.test(x),
  ).length;
  return !(
    special * 2 >= toks.length &&
    !toks.some((x) => ".,;!?".includes(cps(x).at(-1)))
  );
};

const readText = (f) =>
  new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    fs.readFileSync(f),
  );

class Doc {
  constructor(file) {
    this.path = file;
    const raw = readText(file);
    this.crlf = raw.includes("\r\n");
    this.text = raw.replaceAll("\r\n", "\n");
    this.lines = this.text.split("\n");
    this.starts = [];
    let off = 0;
    for (const ln of this.lines) {
      this.starts.push(off);
      off += ln.length + 1;
    }
    this.astro = file.toLowerCase().endsWith(".astro");
    const [fmLines, bodyStart] = splitFm(this.lines);
    this.bodyStart = bodyStart;
    this.fm = this.astro ? new Map() : parseFm(fmLines);
    this.kinds = classify(this.lines, bodyStart);
    this.mask = new Uint8Array(this.text.length);
    this.fmText = [];
    this.textProps = [];
    this.protect();
    let prose = "";
    for (let j = 0; j < this.text.length; j += 1)
      prose += this.mask[j] && this.text[j] !== "\n" ? P : this.text[j];
    this.prose = prose;
  }

  lineno(off) {
    return bisectRight(this.starts, off);
  }

  lineSpan(i) {
    return [
      this.starts[i],
      Math.min(this.text.length, this.starts[i] + this.lines[i].length + 1),
    ];
  }

  lineEnd(line) {
    return this.starts[line - 1] + this.lines[line - 1].length;
  }

  set(a, b, v = 1) {
    this.mask.fill(
      v,
      Math.max(0, a),
      Math.min(this.text.length, Math.max(a, b)),
    );
  }

  work() {
    let w = "";
    for (let j = 0; j < this.text.length; j += 1)
      w += this.mask[j] && this.text[j] !== "\n" ? " " : this.text[j];
    return w;
  }

  protect() {
    const t = this.text;
    this.kinds.forEach((k, i) => {
      if (["fm", "fence", "code", "import"].includes(k))
        this.set(...this.lineSpan(i));
    });
    if (this.bodyStart && this.astro)
      this.jsStrings(this.starts[1], this.starts[this.bodyStart - 1], "code");
    else if (this.bodyStart) this.fmSpans(this.bodyStart - 1);
    let w = this.work();
    const rxs = [
      /<!--[\s\S]*?-->/gu,
      /(`+)[^`\n]*?\1/gu,
      re(String.raw`<(?:https?|mailto|ftp):[^>${WSC}]+>`, "g"),
    ];
    if (this.astro)
      rxs.push(
        re(String.raw`<(style|script)(?!${W})[^>]*>[\s\S]*?</\1${S}*>`, "gi"),
      );
    for (const rx of rxs) {
      for (const m of w.matchAll(rx)) this.set(m.index, m.index + m[0].length);
      w = this.work();
    }
    for (const [a, b, name] of scanTags(w)) {
      this.set(a, b);
      if (this.astro) {
        this.astroAttrs(a, b, name);
        continue;
      }
      for (const m of t.slice(a, b).matchAll(MDX_ATTR)) {
        if (!TEXT_ATTR.test(m[1])) continue;
        const v = m[3] ?? m[4];
        const g = a + m.index + m[0].length - m[2].length + 1;
        this.set(g, g + v.length, 0);
        this.textProps.push([this.lineno(g), name, m[1], v]);
      }
    }
    w = this.work();
    for (let i = 0; i < w.length; i += 1) {
      if (w[i] !== "{") continue;
      let depth = 0;
      let j = i;
      const lim = Math.min(w.length, i + 4000);
      while (j < lim) {
        if (w[j] === "{") depth += 1;
        else if (w[j] === "}") depth -= 1;
        if (depth === 0) break;
        j += 1;
      }
      if (depth === 0) {
        this.set(i, j + 1);
        if (this.astro) this.jsStrings(i + 1, j, "expr");
        i = j;
      }
    }
    w = this.work();
    for (const m of w.matchAll(/\]\(/g)) {
      let depth = 0;
      let j = m.index + 1;
      const lim = Math.min(w.length, m.index + 2000);
      while (j < lim) {
        if (w[j] === "(") depth += 1;
        else if (w[j] === ")") depth -= 1;
        if (depth === 0) break;
        j += 1;
      }
      if (depth === 0) this.set(m.index + 1, j + 1);
    }
    w = this.work();
    for (const m of w.matchAll(/\]\[[^\]\n]*\]/g))
      this.set(m.index + 1, m.index + m[0].length);
    const rest = [
      String.raw`(?<=^|\n)[ \t]{0,3}\[[^\]\n]+\]:[ \t]*${NS}[^\n]*`,
      String.raw`\[\^[^\]\n]+\]`,
      String.raw`\[![A-Za-z]+\]`,
      String.raw`(?<=^|\n)[ \t]*:{3,}[${WC}-]*`,
      String.raw`https?://[^${WSC}<>()\[\]{}"'\x60]+`,
      String.raw`&(?:[A-Za-z]+|#${D}+|#x[0-9A-Fa-f]+);`,
      String.raw`(?<=^|\n)[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*(?=\n|$)`,
    ];
    for (const src of rest)
      for (const m of w.matchAll(re(src, "g")))
        this.set(m.index, m.index + m[0].length);
  }

  edit(a, b) {
    this.set(a, b, 0);
    for (const m of this.text.slice(a, b).matchAll(/\\[^\n]/gu))
      this.set(a + m.index, a + m.index + m[0].length);
  }

  braceEnd(start, limit) {
    const t = this.text;
    let depth = 0;
    let q = null;
    for (let i = start; i < limit; i += 1) {
      const c = t[i];
      if (q) {
        if (c === "\\") i += 1;
        else if (c === q) q = null;
      } else if (c === '"' || c === "'" || c === "`") q = c;
      else if (c === "{") depth += 1;
      else if (c === "}") {
        depth -= 1;
        if (depth === 0) return i + 1;
      }
    }
    return limit;
  }

  astroAttrs(a, b, name) {
    const t = this.text;
    const end = b - 1;
    let i = a + 1 + name.length;
    while (i < end) {
      if (isSpace(t[i]) || t[i] === "/") {
        i += 1;
        continue;
      }
      if (t[i] === "{") {
        i = this.braceEnd(i, end);
        continue;
      }
      ATTR_NAME.lastIndex = i;
      const m = ATTR_NAME.exec(t);
      if (!m) {
        i += 1;
        continue;
      }
      const nm = m[0];
      i += nm.length;
      let j = i;
      while (j < end && isSpace(t[j])) j += 1;
      if (j >= end || t[j] !== "=") continue;
      j += 1;
      while (j < end && isSpace(t[j])) j += 1;
      if (j >= end) break;
      const textOk = !PROT_ATTR.test(nm);
      if (t[j] === '"' || t[j] === "'") {
        const k = find(t, t[j], j + 1, end);
        if (k === -1) break;
        const val = t.slice(j + 1, k);
        if (textOk && strip(val) && (TEXT_ATTR.test(nm) || copyLike(val))) {
          this.edit(j + 1, k);
          this.textProps.push([this.lineno(j + 1), name, nm, val]);
        }
        i = k + 1;
      } else if (t[j] === "{") {
        const k = this.braceEnd(j, end);
        if (textOk && TEXT_ATTR.test(nm)) this.jsStrings(j + 1, k - 1, "expr");
        i = k;
      } else {
        while (j < end && !isSpace(t[j])) j += 1;
        i = j;
      }
    }
  }

  jsString(i, j, b, mode, stack, hist) {
    const t = this.text;
    const p = hist.at(-1) ?? null;
    const top = stack.at(-1) ?? null;
    const key = hist.length > 1 ? hist.at(-2) : null;
    let nj = j + 1;
    while (nj < b && " \t\r\n".includes(t[nj])) nj += 1;
    const isKey =
      nj < b &&
      t[nj] === ":" &&
      top !== null &&
      top[0] === "{" &&
      (p === "{" || p === ",");
    const named = key !== null && key !== "STR";
    let ok = false;
    let label = "";
    if (isKey) ok = false;
    else if (top && top[0] === "[" && (p === "[" || p === ","))
      [ok, label] = [true, "array item"];
    else if (top && top[0] === "{" && p === ":")
      [ok, label] = [!(key && PROT_KEY.test(key)), named ? key : "value"];
    else if (top && top[0] === "{" && top[1] && p === "=")
      [ok, label] = [true, `default ${named ? key : ""}`];
    else if (
      mode === "expr" &&
      [null, "?", "?:", "&&", "||", "??", "=>"].includes(p)
    )
      ok = true;
    const val = t.slice(i + 1, j);
    if (!ok || !copyLike(val)) return;
    this.edit(i + 1, j);
    if (mode === "code")
      this.fmText.push([this.lineno(i + 1), strip(label), val]);
    else this.textProps.push([this.lineno(i + 1), "{}", "string", val]);
  }

  jsStrings(a, b, mode) {
    const t = this.text;
    if (mode === "expr" && /<[A-Za-z/>]/.test(t.slice(a, b))) return;
    const stack = [];
    const hist = [];
    const tern = [];
    const isValue = (p) =>
      p !== null &&
      (["STR", "NUM", ")", "]", "}"].includes(p) ||
        ((p[0] === "_" || p[0] === "$" || isAlpha(p[0])) &&
          !JS_VALUE_KW.has(p)));
    const head = t.slice(0, b);
    let i = a;
    while (i < b) {
      const c = t[i];
      const p = hist.at(-1) ?? null;
      JS_REGEX.lastIndex = i;
      if (isSpace(c)) i += 1;
      else if (t.startsWith("//", i)) {
        const j = find(t, "\n", i, b);
        i = j === -1 ? b : j;
      } else if (t.startsWith("/*", i)) {
        const j = find(t, "*/", i + 2, b);
        i = j === -1 ? b : j + 2;
      } else if (c === "/" && !isValue(p) && JS_REGEX.test(head)) {
        i = JS_REGEX.lastIndex;
        hist.push("NUM");
      } else if (c === "`") {
        let j = i + 1;
        let depth = 0;
        while (j < b) {
          if (t[j] === "\\") {
            j += 2;
            continue;
          }
          if (depth === 0 && t[j] === "`") break;
          if (t.startsWith("${", j)) {
            depth += 1;
            j += 2;
            continue;
          }
          if (depth > 0 && t[j] === "{") depth += 1;
          else if (depth > 0 && t[j] === "}") depth -= 1;
          j += 1;
        }
        hist.push("STR");
        i = j + 1;
      } else if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < b && t[j] !== c && t[j] !== "\n") j += t[j] === "\\" ? 2 : 1;
        if (j >= b || t[j] !== c) {
          i += 1;
          continue;
        }
        this.jsString(i, j, b, mode, stack, hist);
        hist.push("STR");
        i = j + 1;
      } else {
        JS_TOKEN.lastIndex = i;
        const m = JS_TOKEN.exec(t);
        let tok = c;
        if (m && "=<>!+-*/&|?%^~".includes(m[0][0])) {
          tok = m[0];
          if (tok === "?" && !t.startsWith(".", i + 1)) tern.push(stack.length);
        } else if (m) tok = re(`^${D}`).test(m[0]) ? "NUM" : m[0];
        else if ("({[".includes(c))
          stack.push([
            c,
            c === "{" && (JS_DECL.has(p) || ["(", ",", ":"].includes(p)),
          ]);
        else if (")}]".includes(c) && stack.length) stack.pop();
        else if (c === ":" && tern.length && tern.at(-1) === stack.length) {
          tern.pop();
          tok = "?:";
        }
        i += m ? m[0].length : 1;
        hist.push(tok);
      }
      hist.splice(0, Math.max(0, hist.length - 4));
    }
  }

  fmSpans(last) {
    const lines = this.lines;
    const indentOf = (l) => l.length - lstrip(l).length;
    const open = (j, key) => {
      this.set(
        this.starts[j] + indentOf(lines[j]),
        this.starts[j] + rstrip(lines[j]).length,
        0,
      );
      this.fmText.push([j + 1, key, strip(lines[j])]);
    };
    let i = 1;
    while (i < last) {
      const m = FM_KEY.exec(lines[i]);
      if (!m) {
        i += 1;
        continue;
      }
      const key = m[2];
      const val = rstrip(m[4]);
      const indent = m[1].length;
      if (UPDATED_FIELDS.includes(key) && indent === 0)
        this.set(...this.lineSpan(i), 2);
      if (!TEXT_KEY.test(key)) {
        i += 1;
        continue;
      }
      const vs = this.starts[i] + m[1].length + m[2].length + m[3].length;
      if (val[0] === "|" || val[0] === ">") {
        let j = i + 1;
        while (j < last && (!strip(lines[j]) || indentOf(lines[j]) > indent)) {
          if (strip(lines[j])) open(j, key);
          j += 1;
        }
        i = j;
        continue;
      }
      if (val.length >= 2 && "\"'".includes(val[0]) && val.at(-1) === val[0]) {
        this.set(vs + 1, vs + val.length - 1, 0);
        this.fmText.push([i + 1, key, val.slice(1, -1)]);
      } else if (val && !"[{&*!#|>".includes(val[0])) {
        this.set(vs, vs + val.length, 0);
        this.fmText.push([i + 1, key, val]);
      }
      const plain = !val || !"\"'[{&*!#|>".includes(val[0]);
      i += 1;
      while (
        plain &&
        i < last &&
        strip(lines[i]) &&
        indentOf(lines[i]) > indent
      ) {
        if (FM_KEY.test(lines[i]) || lstrip(lines[i]).startsWith("- ")) break;
        open(i, key);
        i += 1;
      }
    }
  }

  headings() {
    const out = [];
    this.kinds.forEach((k, i) => {
      if (k !== "heading") return;
      const s = strip(this.lines[i]);
      out.push([
        i + 1,
        s.length - lstrip(s, "#").length,
        strip(lstrip(s, "#")),
      ]);
    });
    return out;
  }

  status() {
    const now = new Date();
    const today = {
      y: now.getFullYear(),
      m: now.getMonth() + 1,
      d: now.getDate(),
    };
    if (this.astro)
      return {
        status: "page",
        today: iso(today),
        pub_field: null,
        pub: null,
        updated_field: null,
        updated: null,
        raw_lines: [],
      };
    const fm = this.fm;
    const rawRe = new RegExp(
      `^(${[...DATE_FIELDS, ...UPDATED_FIELDS].join("|")}|draft|published):`,
      "u",
    );
    const raw = this.lines
      .slice(1, Math.max(1, this.bodyStart - 1))
      .map((ln, k) => [k + 2, ln])
      .filter(([, ln]) => rawRe.test(ln))
      .map(([n, ln]) => `L${n}: ${rstrip(ln)}`);
    const draft =
      fm.get("draft") === true ||
      pyStr(fm.get("draft")).toLowerCase() === "true" ||
      fm.get("published") === false;
    const pubKey =
      DATE_FIELDS.find((k) => fm.has(k) && typeof fm.get(k) !== "boolean") ??
      null;
    const pub = pubKey ? parseDate(fm.get(pubKey)) : null;
    const updKey = UPDATED_FIELDS.find((k) => fm.has(k)) ?? null;
    let st = "published";
    if (draft) st = "draft";
    else if (pub === null) st = "unknown";
    else if (iso(pub) > iso(today)) st = "scheduled";
    return {
      status: st,
      today: iso(today),
      pub_field: pubKey,
      pub: pub ? iso(pub) : null,
      updated_field: updKey,
      updated: updKey ? pyStr(fm.get(updKey)) : null,
      raw_lines: raw,
    };
  }

  bodyOffset() {
    return this.bodyStart < this.starts.length && !this.astro
      ? this.starts[this.bodyStart]
      : 0;
  }

  save(text) {
    fs.writeFileSync(
      this.path,
      this.crlf ? text.replaceAll("\n", "\r\n") : text,
    );
  }
}

// ---------- helpers ----------

const slugOf = (p) => {
  if (p.toLowerCase().endsWith(".astro"))
    return splitext(
      path.relative(process.cwd(), path.resolve(p)),
    )[0].replaceAll(path.sep, "-");
  const base = splitext(path.basename(p))[0];
  return base === "index" ? path.basename(path.dirname(path.resolve(p))) : base;
};

const joinPath = (a, b) => (a.endsWith("/") ? a + b : `${a}/${b}`);

const isDir = (p) => {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
};

const findPosts = (blogDir) => {
  const out = [];
  const walk = (root) => {
    for (const e of attempt(
      () => fs.readdirSync(root, { withFileTypes: true }),
      [],
    )) {
      const full = joinPath(root, e.name);
      if (!isDir(full)) {
        if (POST_EXT.some((x) => e.name.endsWith(x)) && !e.name.startsWith("_"))
          out.push(full);
      } else if (!e.isSymbolicLink()) walk(full);
    }
  };
  walk(blogDir);
  return out.sort();
};

const headingBefore = (heads, line) => {
  let h = null;
  for (const [ln, , txt] of heads) {
    if (ln > line) break;
    h = txt;
  }
  return h;
};

const words = (s) => s.match(WORD) ?? [];

const isInitial = (doc, p) => {
  const s = doc.prose;
  let j = p - 1;
  let nl = 0;
  while (j >= 0) {
    const c = s[j];
    if (c === "\n") nl += 1;
    else if (!(isSpace(c) || "*_#>[(\"'“‘„«|-+~".includes(c))) break;
    j -= 1;
  }
  if (j < 0 || nl >= 2 || ".!?:…|".includes(s[j])) return true;
  if (!nl) return false;
  const ln = lstrip(doc.lines[doc.lineno(p) - 1]);
  return LIST_ITEM.test(ln) || "#|>".includes(ln[0]);
};

const language = (doc) => {
  const s = doc.prose.slice(doc.bodyOffset());
  let cyr = 0;
  let lat = 0;
  for (const c of s) {
    if (c >= "Ѐ" && c <= "ӿ") cyr += 1;
    else if (/[A-Za-z]/.test(c)) lat += 1;
  }
  const tot = Math.max(1, cyr + lat);
  const ws = words(s).map((w) => w.toLowerCase());
  const stop = ws.filter((w) => EN_STOP.has(w)).length / Math.max(1, ws.length);
  let guess = "mixed";
  if (lat / tot >= 0.8) guess = stop >= 0.15 ? "en" : "latin-other";
  else if (cyr / tot >= 0.8) guess = "cyrillic";
  return {
    guess,
    latin: pyRound((100 * lat) / tot),
    cyrillic: pyRound((100 * cyr) / tot),
    en_stopwords: pyRound(100 * stop),
  };
};

// ---------- conventions ----------

const paragraphs = (doc) => {
  const out = [];
  let a = null;
  doc.kinds.forEach((k, i) => {
    if ((k === "text" || k === "heading") && strip(doc.lines[i])) {
      if (a === null) a = i + 1;
      if (k === "heading") {
        out.push([a, i + 1]);
        a = null;
      }
    } else if (a !== null) {
      out.push([a, i]);
      a = null;
    }
  });
  if (a !== null) out.push([a, doc.lines.length]);
  return out;
};

const lists = (doc) => {
  const out = [];
  let cur = [];
  doc.kinds.forEach((k, i) => {
    if (k === "text" && LIST_ITEM.test(doc.lines[i])) cur.push(i + 1);
    else if (
      k === "text" &&
      cur.length &&
      (doc.lines[i].startsWith(" ") || doc.lines[i].startsWith("\t"))
    )
      return;
    else {
      if (cur.length >= 2) out.push(cur);
      cur = [];
    }
  });
  if (cur.length >= 2) out.push(cur);
  return out;
};

const DASHES = [
  [re("[ \\xa0]—[ \\xa0]", "g"), "em-spaced"],
  [re(String.raw`(?<=[^${WSC}\xa0])—(?=[^${WSC}\xa0])`, "g"), "em-closed"],
  [re("[ \\xa0]–[ \\xa0]", "g"), "en-spaced"],
  [re(String.raw`(?<=${AN})--(?=${AN})|(?<= )--(?= )`, "g"), "double-hyphen"],
  [re(String.raw`(?<=${AN}[ ])-(?=[ ]${AN})`, "g"), "spaced-hyphen"],
];
const EL = String.raw`${L}[${WC}'’-]*(?: ${L}[${WC}'’-]*){0,2}`;

const conventions = (doc, lang) => {
  const out = new Map();
  const key = (k) => bucket(out, k, () => new Map());
  const add = (k, v, line) => bucket(key(k), v, () => []).push(line);
  const s = doc.prose;
  const ln = (o) => doc.lineno(o);
  const hits = (rx) => [...s.matchAll(rx)].map((m) => ln(m.index));
  const body = doc.bodyOffset();
  key("quotes").set(
    "straight",
    hits(/"/g).filter((_, i) => i % 2 === 0),
  );
  key("quotes").set("guillemets", hits(/«/g));
  let low = false;
  for (const m of s.matchAll(/[„“]/g)) {
    if (m[0] === "„") {
      add("quotes", "low-high", ln(m.index));
      low = true;
    } else if (low) low = false;
    else add("quotes", "curly", ln(m.index));
  }
  key("apostrophe").set("straight", hits(re(`(?<=${L})'(?=${L})`, "g")));
  key("apostrophe").set("curly", hits(re(`(?<=${L})’(?=${L})`, "g")));
  for (const [rx, val] of DASHES) key("dash").set(val, hits(rx));
  key("ellipsis").set("dots", hits(/(?<!\.)\.\.\.(?!\.)/g));
  key("ellipsis").set("char", hits(/…/g));
  if (lang === "en") {
    for (const m of s.slice(body).matchAll(WORD)) {
      const v = VARIANTS.get(m[0].toLowerCase());
      if (v) add("variant", v, ln(body + m.index));
    }
    for (const [pa, pb] of paragraphs(doc)) {
      const a = doc.starts[pa - 1];
      const seg = s.slice(a, doc.lineEnd(pb)).replaceAll("\n", " ");
      for (const m of seg.matchAll(
        re(`(${EL}), (${EL}), (?:and|or) ${L}`, "g"),
      ))
        add("serial-comma", "yes", ln(a + m.index));
      for (const m of seg.matchAll(
        re(`(${EL}), (${EL}) (?:and|or) ${L}`, "g"),
      )) {
        const first = splitWs(m[1]);
        if (first.length === 1 && TRANSITION.has(first[0].toLowerCase()))
          continue;
        if (seg.slice(Math.max(0, m.index - 2), m.index).endsWith(", "))
          continue;
        add("serial-comma", "no", ln(a + m.index));
      }
    }
  }
  for (const [line] of doc.headings()) {
    const txt = s.slice(doc.starts[line - 1], doc.lineEnd(line));
    let caps = 0;
    let lows = 0;
    for (const w of words(lstrip(txt, "#")).slice(1)) {
      const chars = cps(w);
      if (
        MINOR.has(w.toLowerCase()) ||
        chars.length < 2 ||
        chars.slice(1).some((c) => isUpper(c))
      )
        continue;
      if (isUpper(chars[0])) caps += 1;
      else if (isLower(w)) lows += 1;
    }
    if (caps + lows) {
      const r = caps / (caps + lows);
      if (r >= 0.75 && caps >= 2) add("heading-case", "title", line);
      else if (r <= 0.34) add("heading-case", "sentence", line);
    }
  }
  for (const lst of lists(doc)) {
    for (const line of lst) {
      const raw = doc.lines[line - 1];
      const item = raw.slice(LIST_ITEM.exec(raw)[0].length);
      const pr = rstrip(
        s.slice(doc.starts[line - 1], doc.lineEnd(line)),
        ` ${P}`,
      );
      if (pr) {
        const end = pr.at(-1);
        let v = "other";
        if (".!?".includes(end)) v = "period";
        else if (!":;,".includes(end)) v = "none";
        add("list-end", v, line);
      }
      const first = firstCp(lstrip(item, "*_ \"“'‘"));
      if (
        isAlpha(first) &&
        !["`", "<", "{", "["].some((x) => item.startsWith(x))
      )
        add("list-start", isUpper(first) ? "capital" : "lower", line);
    }
  }
  return out;
};

const dominant = (counts) => {
  const c = new Map(
    [...counts.entries()]
      .filter(([, v]) => v.length)
      .map(([k, v]) => [k, v.length]),
  );
  const top = mostCommon(c, 2);
  if (!top.length || (top.length > 1 && top[0][1] === top[1][1])) return null;
  return top[0][0];
};

const casings = (doc) => {
  const forms = new Map();
  const where = new Map();
  const rx = new RegExp(WORD);
  rx.lastIndex = doc.bodyOffset();
  for (let m = rx.exec(doc.prose); m; m = rx.exec(doc.prose)) {
    const w = m[0];
    const line = doc.lineno(m.index);
    if (
      doc.kinds[line - 1] === "heading" ||
      cps(w).length < 2 ||
      isInitial(doc, m.index)
    )
      continue;
    const low = w.toLowerCase();
    const f = bucket(forms, low, () => new Map());
    f.set(w, (f.get(w) ?? 0) + 1);
    bucket(
      bucket(where, low, () => new Map()),
      w,
      () => [],
    ).push(line);
  }
  return [forms, where];
};

// ---------- scan ----------

const mechanical = (doc) => {
  const ev = [];
  const t = doc.text;
  const s = doc.prose;
  const ok = (a, b) => doc.mask.subarray(a, b).every((v) => v === 0);
  for (const m of s.matchAll(
    re(String.raw`(?<!${W})(${L}+)(${S}+)(\1)(?!${W})`, "gi"),
  )) {
    if (!m[2].includes("\n\n"))
      ev.push([
        "DOUBLE",
        doc.lineno(m.index),
        `"${m[0].replaceAll("\n", " ")}"`,
      ]);
  }
  const checks = [
    [String.raw`(?<=${NS})  +(?=${NS})`, "double space"],
    [
      String.raw`(?<=${W}) +(?:[,;:!?]|\.(?!\.))(?=${S}|$)`,
      "space before punctuation",
    ],
    [String.raw`(?<=${L}),(?=${L})`, "no space after comma"],
    [String.raw`(?<=[a-z])\.(?=[A-Z][a-z])`, "no space after period"],
    [String.raw`([!?,;])\1+|(?<!\.)\.\.(?!\.)`, "repeated punctuation"],
  ];
  for (const [src, what] of checks) {
    for (const m of t.matchAll(re(src, "g"))) {
      const end = m.index + m[0].length;
      const line = doc.lineno(m.index);
      if (!ok(m.index, end) || lstrip(doc.lines[line - 1]).startsWith("|"))
        continue;
      const before = cps(t.slice(Math.max(0, m.index - 25), m.index))
        .slice(-12)
        .join("");
      const after = cps(t.slice(end, end + 24))
        .slice(0, 12)
        .join("");
      ev.push([
        what.includes("space") ? "SPACE" : "PUNCT",
        line,
        `${what}: "${(before + m[0] + after).replaceAll("\n", " ")}"`,
      ]);
    }
  }
  const apos = re(`${L}’${L}`, "g");
  for (const [a, b] of paragraphs(doc)) {
    const rows = [];
    for (let i = a; i <= b; i += 1)
      rows.push(
        s.slice(doc.starts[i - 1], doc.lineEnd(i)).replace(LIST_ITEM, ""),
      );
    const seg = rows.join("\n");
    const issues = [];
    for (const [o, c] of [
      ["(", ")"],
      ["[", "]"],
      ["“", "”"],
      ["‘", "’"],
      ["«", "»"],
    ]) {
      let no = count(seg, o);
      let nc = count(seg, c);
      if (o === "‘") nc -= (seg.match(apos) ?? []).length;
      if (o === "“") no -= count(seg, "„");
      if (no !== nc) issues.push(`${o}${c} ${no}/${nc}`);
    }
    if (count(seg, '"') % 2) issues.push('" odd');
    if (count(seg, "**") % 2) issues.push("** odd");
    if (issues.length) ev.push(["PAIR", a, `L${a}–${b}: ${issues.join(", ")}`]);
  }
  return ev.sort(
    (x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : Number(x[0] > y[0])),
  );
};

const outline = (doc) => {
  const bounds = [
    [doc.bodyStart + 1, "(intro)"],
    ...doc
      .headings()
      .map(([ln, lvl, txt]) => [ln, `${"#".repeat(lvl)} ${txt}`]),
  ];
  const out = [];
  bounds.forEach(([a, name], k) => {
    const b = k + 1 < bounds.length ? bounds[k + 1][0] - 1 : doc.lines.length;
    if (b < a) return;
    const n = words(doc.prose.slice(doc.starts[a - 1], doc.lineEnd(b))).length;
    if (n || k) out.push({ lines: [a, b], section: name, words: n });
  });
  return out;
};

const lineList = (ls, n) => ls.slice(0, n).join(",");

const cmdScan = (a) => {
  const doc = new Doc(a.post);
  const lang = language(doc);
  const conv = conventions(doc, lang.guess);
  const [forms, where] = casings(doc);
  const sib = [];
  if (a.blogDir) {
    const me = path.resolve(a.post);
    for (const p of findPosts(a.blogDir)) {
      if (path.resolve(p) === me) continue;
      const d = attempt(() => new Doc(p), null);
      if (!d) continue;
      const lg = language(d).guess;
      sib.push([slugOf(p), lg, conventions(d, lg), casings(d)[0]]);
    }
  }
  const keys = [
    "variant",
    "serial-comma",
    "quotes",
    "apostrophe",
    "dash",
    "ellipsis",
    "heading-case",
    "list-end",
    "list-start",
  ];
  const table = keys.map((k) => {
    const post = new Map(
      [...(conv.get(k) ?? new Map()).entries()].filter(([, v]) => v.length),
    );
    const doms = new Map();
    for (const [, lg, c] of sib) {
      if (lg !== lang.guess) continue;
      const dm = dominant(c.get(k) ?? new Map());
      if (dm !== null) doms.set(dm, (doms.get(dm) ?? 0) + 1);
    }
    const m = [...doms.values()].reduce((x, y) => x + y, 0);
    const top = mostCommon(doms, 1);
    let verdict = "mixed";
    if (!sib.length) verdict = "no siblings";
    else if (top.length && top[0][1] >= 3 && top[0][1] / m >= 0.6)
      verdict = `convention ${top[0][0]} (${top[0][1]}/${m} posts)`;
    else if (m < 3) verdict = `insufficient (${m} posts)`;
    return {
      key: k,
      post: Object.fromEntries(post),
      post_dominant: dominant(post),
      siblings: Object.fromEntries(doms),
      verdict,
    };
  });
  const sibForms = new Map();
  for (const [, , , f] of sib) {
    for (const [low, c] of f) {
      const sc = bucket(sibForms, low, () => new Map());
      for (const form of c.keys()) sc.set(form, (sc.get(form) ?? 0) + 1);
    }
  }
  const caseEv = [];
  for (const [low, c] of [...forms.entries()].sort((x, y) =>
    x[0] < y[0] ? -1 : 1,
  )) {
    const sc = sibForms.get(low) ?? new Map();
    const top = mostCommon(sc, 1);
    const total = [...sc.values()].reduce((x, y) => x + y, 0);
    const sibDom =
      top.length && top[0][1] >= 3 && top[0][1] / Math.max(1, total) >= 0.6
        ? top[0][0]
        : null;
    const fs_ = [...c.keys()];
    const off =
      sibDom !== null &&
      fs_.some((f) => f !== sibDom) &&
      (low !== sibDom || fs_.some((f) => f !== low));
    const cand = sibDom === null ? fs_ : [...fs_, sibDom];
    if ((fs_.length > 1 || off) && cand.some((f) => f !== low)) {
      caseEv.push({
        word: low,
        post: Object.fromEntries(fs_.map((f) => [f, where.get(low).get(f)])),
        siblings: Object.fromEntries(mostCommon(sc, 4)),
        sibling_dominant: sibDom,
      });
    }
  }
  const st = doc.status();
  const res = {
    file: a.post,
    slug: slugOf(a.post),
    ...st,
    language: lang,
    outline: outline(doc),
    frontmatter_text: doc.fmText,
    text_props: doc.textProps,
    mechanical: mechanical(doc),
    case: caseEv.slice(0, 40),
    conventions: table,
    siblings: sib.length,
  };
  res.in_scope_words =
    res.outline.reduce((x, o) => x + o.words, 0) +
    doc.fmText.reduce((x, f) => x + words(f[2]).length, 0);
  if (a.json) return JSON.stringify(res, null, 1);
  const o = [
    "== status",
    `${a.post} · slug ${res.slug} · ${st.status} · today ${st.today}`,
    `pub: ${pyStr(st.pub_field)}=${pyStr(st.pub)} · updated: ${pyStr(st.updated_field)}=${pyStr(st.updated)}`,
    ...st.raw_lines.map((r) => `  ${r}`),
    `language: ${lang.guess} (latin ${lang.latin}% · cyrillic ${lang.cyrillic}% · english stopwords ${lang.en_stopwords}%)`,
    `== outline (in-scope words; read every unit) · total ${res.in_scope_words}`,
  ];
  for (const [line, k, v] of doc.fmText)
    o.push(`  L${`${line}`.padEnd(4)} frontmatter ${k}: ${words(v).length}w`);
  for (const x of res.outline)
    o.push(`  L${x.lines[0]}–${x.lines[1]} ${x.section} · ${x.words}w`);
  for (const [line, tag, attr, v] of doc.textProps)
    o.push(`  L${`${line}`.padEnd(4)} <${tag} ${attr}> ${words(v).length}w`);
  o.push("== mechanical evidence");
  for (const [kind, line, msg] of res.mechanical)
    o.push(`  ${kind.padEnd(6)} L${`${line}`.padEnd(4)} ${msg}`);
  if (!res.mechanical.length) o.push("  (none)");
  o.push("== casing (non-initial prose; siblings = posts using each form)");
  for (const c of res.case) {
    const post = Object.entries(c.post)
      .map(
        ([f, ls]) =>
          `${f}×${ls.length} (L${lineList(
            [...new Set(ls)].sort((x, y) => x - y),
            6,
          )})`,
      )
      .join(" · ");
    const sibs =
      Object.entries(c.siblings)
        .map(([f, n]) => `${f} ${n}`)
        .join(" · ") || "-";
    o.push(
      `  ${c.word}: post ${post} · siblings ${sibs}${c.sibling_dominant ? ` → ${c.sibling_dominant}` : ""}`,
    );
  }
  if (!res.case.length) o.push("  (none)");
  o.push(
    `== conventions · ${sib.length} siblings · post value×count (lines) | siblings' dominant values → verdict`,
  );
  for (const r of table) {
    const post = stableDesc(
      Object.entries(r.post).map(([v, ls]) => [v, ls.length, ls]),
    )
      .map(([v, n, ls]) => `${v}×${n} (L${lineList(ls, 8)})`)
      .join(" · ");
    const sibs = stableDesc(Object.entries(r.siblings))
      .map(([v, n]) => `${v} ${n}`)
      .join(" · ");
    o.push(
      `  ${r.key.padEnd(13)} ${post || "-"} | ${sibs || "-"} → ${r.verdict}`,
    );
  }
  return o.join("\n");
};

// ---------- show ----------

const pyInt = (s, what) => {
  const t = strip(s);
  if (!/^[+-]?[0-9]+(?:_[0-9]+)*$/.test(t))
    throw new Usage(`${what}: invalid int value: ${repr(s)}`);
  return Number(t.replaceAll("_", ""));
};

const parseRange = (r, n, what) => {
  const k = r.indexOf("-");
  const a = pyInt(k === -1 ? r : r.slice(0, k), what);
  const b = k === -1 || r.slice(k + 1) === "" ? a : pyInt(r.slice(k + 1), what);
  return [Math.max(1, Math.min(a, b)), Math.min(n, Math.max(a, b))];
};

const unitPara = (doc, line) => {
  const k = doc.kinds;
  const i = line - 1;
  if (i < 0 || i >= k.length) throw new Fail(`L${line} out of range`);
  if (k[i] === "code" || k[i] === "fence") {
    let a = i;
    while (a > 0 && k[a] !== "fence") a -= 1;
    let b = a + 1;
    while (b < k.length && k[b] === "code") b += 1;
    return [a + 1, b];
  }
  if (!strip(doc.lines[i]))
    throw new Fail(`L${line} is blank — pass a line inside the paragraph`);
  const stop = ["fence", "code", "fm", "heading"];
  let a = i;
  let b = i;
  if (k[i] !== "heading" && k[i] !== "fm") {
    while (a > 0 && strip(doc.lines[a - 1]) && !stop.includes(k[a - 1])) a -= 1;
    while (
      b < k.length - 1 &&
      strip(doc.lines[b + 1]) &&
      !stop.includes(k[b + 1])
    )
      b += 1;
  }
  return [a + 1, b + 1];
};

const unitSection = (doc, line) => {
  const heads = doc.headings();
  let start = doc.bodyStart + 1;
  let level = 0;
  for (const [ln, lvl] of heads) if (ln <= line) [start, level] = [ln, lvl];
  let end = doc.lines.length;
  const next = heads.find(
    ([ln, lvl]) => ln > start && (level === 0 || lvl <= level),
  );
  if (next) end = next[0] - 1;
  if (level === 0)
    while (
      start < end &&
      ["import", "blank", "fm"].includes(doc.kinds[start - 1])
    )
      start += 1;
  while (end > start && !strip(doc.lines[end - 1])) end -= 1;
  return [start, end];
};

const render = (doc, lo, hi, marks, context, n) => {
  const clo = Math.max(1, lo - context);
  const chi = Math.min(n, hi + context);
  const w = `${chi}`.length;
  const heading =
    headingBefore(doc.headings(), lo) ||
    (lo < doc.bodyStart ? "(frontmatter)" : "(intro)");
  const out = [`L${lo}–${hi} · § ${heading}`];
  for (let i = clo; i <= chi; i += 1) {
    const bar = i < lo || i > hi ? "┆" : "│";
    out.push(
      rstrip(
        `${marks.has(i) ? "▸" : " "} ${`${i}`.padStart(w)} ${bar} ${doc.lines[i - 1]}`,
      ),
    );
  }
  return out;
};

const cmdShow = (a) => {
  const doc = new Doc(a.post);
  const n = doc.lines.length - (doc.lines.at(-1) === "" ? 1 : 0);
  const marks = new Set();
  for (const r of a.mark) {
    const [x, y] = parseRange(r, n, "--mark");
    for (let i = x; i <= y; i += 1) marks.add(i);
  }
  if (a.around !== undefined) {
    const pts = [
      ...new Set(
        a.around
          .split(",")
          .filter((x) => strip(x))
          .map((x) => pyInt(x, "--around")),
      ),
    ].sort((x, y) => x - y);
    if (!pts.length) throw new Usage("--around: no lines given");
    for (const p of pts) marks.add(p);
    const clusters = [];
    for (const p of pts) {
      if (clusters.length && p - clusters.at(-1)[1] <= 3)
        clusters.at(-1)[1] = p;
      else clusters.push([p, p]);
    }
    const out = [];
    for (const [lo, hi] of clusters) {
      if (out.length) out.push("  ⋮");
      out.push(...render(doc, lo, hi, marks, a.context, n));
    }
    return out.join("\n");
  }
  const pick = () => {
    if (a.lines !== undefined) return parseRange(a.lines, n, "--lines");
    return a.para !== undefined
      ? unitPara(doc, a.para)
      : unitSection(doc, a.section);
  };
  const [lo, hi] = pick();
  return render(doc, lo, hi, marks, a.context, n).join("\n");
};

// ---------- fixes ----------

const readFixes = () => {
  const src = attempt(() => fs.readFileSync(0, "utf8"), "");
  let data;
  try {
    data = JSON.parse(src);
  } catch (e) {
    throw new Fail(`fixes JSON on stdin: ${e.message}`, { cause: e });
  }
  if (data && typeof data === "object" && !Array.isArray(data)) data = [data];
  if (
    !Array.isArray(data) ||
    data.some((x) => !x || typeof x !== "object" || Array.isArray(x))
  ) {
    throw new Fail(
      "fixes JSON on stdin: expected a fix object or a list of them",
    );
  }
  return data;
};

const segments = (doc) => {
  const out = [];
  let a = null;
  doc.mask.forEach((v, j) => {
    if (v === 1 && a === null) a = j;
    else if (v !== 1 && a !== null) {
      out.push([a, j]);
      a = null;
    }
  });
  if (a !== null) out.push([a, doc.mask.length]);
  return out;
};

const locate = (doc, fx, segs) => {
  for (const k of ["id", "code", "line", "old", "new"])
    if (!Object.hasOwn(fx, k)) return [null, null, `missing field ${k}`];
  if (!CODES.includes(fx.code))
    return [
      null,
      null,
      `unknown code ${pyStr(fx.code)} (∈ ${CODES.join(" ")})`,
    ];
  const { old, new: nw, line } = fx;
  if (!Number.isInteger(line) || line < 1 || line > doc.lines.length)
    return [null, null, "line out of range"];
  if (typeof old !== "string" || typeof nw !== "string")
    return [null, null, "old and new must be strings"];
  if (!old) return [null, null, "empty old — include an anchor word"];
  if (old === nw) return [null, null, "old == new"];
  const a0 = doc.starts[line - 1];
  const a1 = doc.lineEnd(line);
  const hits = [];
  for (
    let k = doc.text.indexOf(old, a0);
    k !== -1 && k <= a1;
    k = doc.text.indexOf(old, k + 1)
  )
    hits.push(k);
  if (!hits.length)
    return [
      null,
      null,
      `old not found starting on L${line}: ${repr(cut(doc.lines[line - 1], 160))}`,
    ];
  if (hits.length > 1)
    return [
      null,
      null,
      `ambiguous: ${hits.length} matches start on L${line} — extend old`,
    ];
  const s = hits[0];
  const e = s + old.length;
  const inside = [];
  for (const [x, y] of segs) {
    if (y <= s || x >= e) continue;
    if (x < s || y > e || doc.astro)
      return [
        null,
        null,
        `cuts protected text ${repr(cut(doc.text.slice(x, y), 60))} — move the boundary of old`,
      ];
    inside.push(doc.text.slice(x, y));
  }
  let pos = 0;
  for (const seg of inside) {
    pos = nw.indexOf(seg, pos);
    if (pos === -1)
      return [null, null, `changes protected text ${repr(cut(seg, 60))}`];
    pos += seg.length;
  }
  return [s, e, null];
};

const opcodes = (a, b) => {
  const b2j = new Map();
  b.forEach((e, i) => bucket(b2j, e, () => []).push(i));
  const longest = (alo, ahi, blo, bhi) => {
    let [besti, bestj, bestsize] = [alo, blo, 0];
    let j2len = new Map();
    for (let i = alo; i < ahi; i += 1) {
      const next = new Map();
      for (const j of b2j.get(a[i]) ?? []) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const k = (j2len.get(j - 1) ?? 0) + 1;
        next.set(j, k);
        if (k > bestsize) [besti, bestj, bestsize] = [i - k + 1, j - k + 1, k];
      }
      j2len = next;
    }
    return [besti, bestj, bestsize];
  };
  const queue = [[0, a.length, 0, b.length]];
  const blocks = [];
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop();
    const [i, j, k] = longest(alo, ahi, blo, bhi);
    if (!k) continue;
    blocks.push([i, j, k]);
    if (alo < i && blo < j) queue.push([alo, i, blo, j]);
    if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
  }
  blocks.sort((x, y) => x[0] - y[0]);
  const merged = [];
  let [i1, j1, k1] = [0, 0, 0];
  for (const [i2, j2, k2] of blocks) {
    if (i1 + k1 === i2 && j1 + k1 === j2) k1 += k2;
    else {
      if (k1) merged.push([i1, j1, k1]);
      [i1, j1, k1] = [i2, j2, k2];
    }
  }
  if (k1) merged.push([i1, j1, k1]);
  merged.push([a.length, b.length, 0]);
  const ops = [];
  let [i, j] = [0, 0];
  for (const [ai, bj, size] of merged) {
    if (i < ai || j < bj)
      ops.push([
        i < ai && j < bj ? "replace" : ["insert", "delete"][Number(i < ai)],
        i,
        ai,
        j,
        bj,
      ]);
    [i, j] = [ai + size, bj + size];
    if (size) ops.push(["equal", ai, i, bj, j]);
  }
  return ops;
};

const wdiff = (a, b, keep = 6) => {
  const ta = a.match(DIFF_TOKEN) ?? [];
  const tb = b.match(DIFF_TOKEN) ?? [];
  const ops = opcodes(ta, tb);
  const isWord = re(`^${AN}`);
  const nwords = (seg) => seg.filter((t) => isWord.test(t)).length;
  const head = (seg) => {
    for (let i = 0; i < seg.length; i += 1)
      if (isSpaces(seg[i]) && nwords(seg.slice(0, i)) >= keep)
        return `${seg.slice(0, i).join("")} …`;
    return seg.join("");
  };
  const tail = (seg) => {
    for (let i = seg.length - 1; i >= 0; i -= 1)
      if (isSpaces(seg[i]) && nwords(seg.slice(i + 1)) >= keep)
        return `… ${seg.slice(i + 1).join("")}`;
    return seg.join("");
  };
  const chunk = (toks) => {
    const s = toks.join("");
    return !re(AN).test(s) && (isSpaces(s) || /[-+]/.test(s)) ? `"${s}"` : s;
  };
  const out = [];
  ops.forEach(([tag, i1, i2, j1, j2], idx) => {
    if (tag !== "equal") {
      if (i2 > i1) out.push(`[-${chunk(ta.slice(i1, i2))}-]`);
      if (j2 > j1) out.push(`{+${chunk(tb.slice(j1, j2))}+}`);
      return;
    }
    const seg = ta.slice(i1, i2);
    const first = idx === 0;
    const last = idx === ops.length - 1;
    if (first && last) out.push(seg.join(""));
    else if (first) out.push(tail(seg));
    else if (last) out.push(head(seg));
    else if (nwords(seg) > 2 * keep)
      out.push(
        `${cps(head(seg)).slice(0, -2).join("")} … ${cps(tail(seg)).slice(2).join("")}`,
      );
    else out.push(seg.join(""));
  });
  return out.join("").replaceAll("\n", "⏎ ");
};

const validate = (doc, fixes, ids = null, overlap = false) => {
  const segs = segments(doc);
  const seen = new Set();
  const errs = [];
  const good = [];
  for (const fx of fixes) {
    const fid = Object.hasOwn(fx, "id") ? pyStr(fx.id) : "?";
    if (seen.has(fid)) {
      errs.push([fid, "duplicate id"]);
      continue;
    }
    seen.add(fid);
    if (ids !== null && !ids.has(fid)) continue;
    const [s, e, err] = locate(doc, fx, segs);
    if (err) errs.push([fid, err]);
    else good.push([s, e, fx]);
  }
  if (ids !== null)
    for (const i of [...ids].filter((x) => !seen.has(x)).sort())
      errs.push([i, "id not in fixes"]);
  if (overlap) {
    good.sort((x, y) => x[0] - y[0]);
    for (let k = 1; k < good.length; k += 1) {
      if (good[k][0] < good[k - 1][1])
        errs.push([
          pyStr(good[k][2].id),
          `overlaps ${pyStr(good[k - 1][2].id)} — pick one`,
        ]);
    }
  }
  return [good, errs];
};

const cmdDiff = (a) => {
  const doc = new Doc(a.post);
  const fixes = readFixes();
  const [good, errs] = validate(doc, fixes);
  const rows = new Map(good.map(([s, e, fx]) => [fx, [s, e]]));
  const w = Math.max(2, ...fixes.map((f) => pyStr(f.id ?? "").length));
  const out = [];
  for (const fx of fixes) {
    if (!rows.has(fx)) continue;
    const [s, e] = rows.get(fx);
    const ca = doc.starts[doc.lineno(s) - 1];
    const cb = doc.lineEnd(doc.lineno(Math.max(s, e - 1)));
    const after = doc.text.slice(ca, s) + fx.new + doc.text.slice(e, cb);
    const why = fx.why ? `  — ${pyStr(fx.why)}` : "";
    out.push(
      `${pyStr(fx.id).padEnd(w)} L${`${fx.line}`.padEnd(4)} ${fx.code.padEnd(5)} ${wdiff(doc.text.slice(ca, cb), after)}${why}`,
    );
  }
  for (const [fid, err] of errs) out.push(`${fid.padEnd(w)} ERROR ${err}`);
  return [out.join("\n"), errs.length ? 1 : 0];
};

const cmdApply = (a) => {
  const doc = new Doc(a.post);
  const fixes = readFixes();
  const ids = a.ids
    ? new Set(
        a.ids
          .split(",")
          .map((x) => strip(x))
          .filter(Boolean),
      )
    : null;
  const [good, errs] = validate(doc, fixes, ids, true);
  if (errs.length)
    return [
      [
        ...errs.map(([fid, err]) => `${fid} ERROR ${err}`),
        "nothing written",
      ].join("\n"),
      1,
    ];
  let text = doc.text;
  for (const [s, e, fx] of [...good].sort((x, y) => y[0] - x[0]))
    text = text.slice(0, s) + fx.new + text.slice(e);
  doc.save(text);
  let delta = 0;
  const applied = [];
  for (const [, , fx] of good) {
    applied.push(`${pyStr(fx.id)} (L${fx.line}→L${fx.line + delta})`);
    delta += count(fx.new, "\n") - count(fx.old, "\n");
  }
  return [`applied: ${applied.join(", ")} · line delta ${signed(delta)}`, 0];
};

const cmdSnap = (a) => {
  const d = path.join(os.tmpdir(), "blog-proofreader");
  fs.mkdirSync(d, { recursive: true });
  const n = new Date();
  const stamp = `${n.getFullYear()}${pad(n.getMonth() + 1)}${pad(n.getDate())}-${pad(n.getHours())}${pad(n.getMinutes())}${pad(n.getSeconds())}`;
  const dst = path.join(d, `${slugOf(a.post)}.${stamp}${splitext(a.post)[1]}`);
  fs.cpSync(a.post, dst, { preserveTimestamps: true });
  return dst;
};

const cmdStamp = (a) => {
  const doc = new Doc(a.post);
  const day = fromIso(a.date);
  if (!day) throw new Fail("--date must be YYYY-MM-DD");
  if (doc.astro) throw new Fail(".astro target has no updatedDate");
  if (!doc.bodyStart) throw new Fail("no frontmatter");
  const keyLine = (keys) => {
    const rx = new RegExp(`^(${keys.join("|")}):`, "u");
    for (let i = 1; i < doc.bodyStart - 1; i += 1)
      if (rx.test(doc.lines[i])) return i;
    return null;
  };
  const pub = keyLine(DATE_FIELDS);
  const upd = keyLine(UPDATED_FIELDS);
  const model = upd ?? pub;
  if (model === null)
    throw new Fail(`no date line to mirror (${DATE_FIELDS.join("|")})`);
  const m = re(String.raw`^([${WC}-]+):(${S}*)(['"]?)([^\n]*?)\3${S}*$`).exec(
    doc.lines[model],
  );
  const fmt = DATE_FMTS.find((f) => strptime(strip(m[4]), f)) ?? "%Y-%m-%d";
  const field = upd !== null ? m[1] : a.field;
  const line = `${field}:${m[2] || " "}${m[3]}${strftime(day, fmt)}${m[3]}`;
  const lines = [...doc.lines];
  if (upd === null) {
    lines.splice(pub + 1, 0, line);
    doc.save(lines.join("\n"));
    return `L${pub + 2} ${line} (inserted)`;
  }
  lines[upd] = line;
  doc.save(lines.join("\n"));
  return `L${upd + 1} ${line} (was: ${doc.lines[upd]})`;
};

const LOG_HEAD = [
  "---",
  "id: proofreader-decisions",
  "status: active",
  "kind: decisions",
  "skill: blog-proofreader",
  "updated: {date}",
  "---",
  "# Proofreader decisions",
  "",
  "| Date | Post | Item | Pick | Answer | scores |",
  "| --- | --- | --- | --- | --- | --- |",
];
const cell = (v) => String(v).replace(/\r?\n/g, " ").replaceAll("|", "\\|");

const readRow = () => {
  const src = attempt(() => fs.readFileSync(0, "utf8"), "");
  let row;
  try {
    row = JSON.parse(src);
  } catch (e) {
    throw new Fail(`row JSON on stdin: ${e.message}`, { cause: e });
  }
  if (!row || typeof row !== "object" || Array.isArray(row))
    throw new Fail("row JSON on stdin: expected one object");
  const missing = ["date", "post", "item", "pick", "answer"].filter(
    (k) => typeof row[k] !== "string" || !row[k].trim(),
  );
  if (missing.length) throw new Fail(`row: missing ${missing.join(", ")}`);
  if (!fromIso(row.date)) throw new Fail("row: date must be YYYY-MM-DD");
  return row;
};

const cmdLog = (a) => {
  const row = readRow();
  let scores = row.scores ?? "none";
  if (typeof scores !== "string") scores = JSON.stringify(scores);
  const line = `| ${[row.date, row.post, row.item, row.pick, `"${row.answer}"`, scores].map(cell).join(" | ")} |`;
  const exists = isFile(a.post);
  let text = exists
    ? fs.readFileSync(a.post, "utf8")
    : `${LOG_HEAD.join("\n").replace("{date}", row.date)}\n`;
  if (
    exists &&
    !text.includes("| Date | Post | Item | Pick | Answer | scores |")
  )
    throw new Fail(`${a.post}: not a decisions log (table header missing)`);
  text = text.replace(/^updated: .*$/mu, `updated: ${row.date}`);
  if (!text.endsWith("\n")) text += "\n";
  fs.mkdirSync(path.dirname(path.resolve(a.post)), { recursive: true });
  fs.writeFileSync(a.post, `${text}${line}\n`);
  return `${exists ? "appended" : "created"} ${a.post}: ${line}`;
};

const protectedSeq = (doc) => {
  const out = [];
  let cur = "";
  let start = null;
  for (let j = 0; j < doc.text.length; j += 1) {
    const v = doc.mask[j];
    if (v === 1) {
      if (start === null) start = j;
      cur += doc.text[j];
    } else if (v === 0 && cur) {
      out.push([cur, doc.lineno(start)]);
      cur = "";
      start = null;
    }
  }
  if (cur) out.push([cur, doc.lineno(start)]);
  return out;
};

const cmdCheck = (a) => {
  const now = new Doc(a.post);
  const orig = new Doc(a.orig);
  const po = protectedSeq(orig);
  const pn = protectedSeq(now);
  const bad = opcodes(
    po.map((x) => x[0]),
    pn.map((x) => x[0]),
  ).filter((op) => op[0] !== "equal");
  const out = [`lines: ${orig.lines.length} → ${now.lines.length}`];
  if (bad.length) {
    out.push(`protected: ${bad.length} differences`);
    const show = (xs) =>
      xs.map(([t, l]) => `L${l} ${repr(cut(t, 70))}`).join(" | ") || "-";
    for (const [, i1, i2, j1, j2] of bad.slice(0, 20))
      out.push(
        `  orig ${show(po.slice(i1, i2))} → now ${show(pn.slice(j1, j2))}`,
      );
  } else out.push(`protected: identical (${pn.length} segments)`);
  const upd = (d) =>
    d.lines
      .slice(0, d.bodyStart)
      .filter((_, i) => d.mask[d.starts[i]] === 2)
      .map((l) => strip(l));
  const uo = upd(orig).join(" · ");
  const un = upd(now).join(" · ");
  out.push(
    `updatedDate: ${uo === un ? "unchanged" : `${uo || "absent"} → ${un || "absent"}`}`,
  );
  const toks = (d) =>
    [...d.prose.replaceAll(P, " ").matchAll(TOKEN)].map((m) => [
      m[0],
      d.lineno(m.index),
    ]);
  const to = toks(orig);
  const tn = toks(now);
  const per = new Map();
  for (const [tag, i1, i2, j1, j2] of opcodes(
    to.map((x) => x[0]),
    tn.map((x) => x[0]),
  )) {
    if (tag === "equal") continue;
    const line = j2 > j1 ? tn[j1][1] : to[i1][1];
    const r = bucket(per, line, () => [0, 0]);
    r[0] += i2 - i1;
    r[1] += j2 - j1;
  }
  const changed = [...per.values()].reduce(
    (x, [r, d]) => x + Math.max(r, d),
    0,
  );
  out.push(
    `changed tokens: ${changed} of ${to.length} (${fixed1((100 * changed) / Math.max(1, to.length))}%) on ${per.size} lines`,
  );
  if (per.size) {
    out.push(
      `  ${[...per.entries()]
        .sort((x, y) => x[0] - y[0])
        .map(([l, [r, d]]) => `L${l} −${r} +${d}`)
        .join(" · ")}`,
    );
  }
  return [out.join("\n"), bad.length ? 1 : 0];
};

// ---------- CLI ----------

const COMMANDS = {
  scan: { "--blog-dir": "str", "--json": "flag" },
  show: {
    "--para": "int",
    "--section": "int",
    "--lines": "str",
    "--around": "str",
    "--context": "int",
    "--mark": "list",
  },
  diff: {},
  apply: { "--ids": "str" },
  snap: {},
  check: { "--orig": "str" },
  stamp: { "--date": "str", "--field": "str" },
  log: {},
};
const REQUIRED = { check: ["--orig"], stamp: ["--date"] };
const UNITS = ["--para", "--section", "--lines", "--around"];
const camel = (opt) =>
  opt.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase());

const matchOpt = (spec, name) => {
  const all = [...Object.keys(spec), "--help"];
  if (all.includes(name)) return name;
  const hit = all.find((o) => o.startsWith(name));
  if (!hit) throw new Usage(`unrecognized argument: ${name}`);
  return hit;
};

const looksLikeOption = (s) =>
  s.startsWith("-") && s !== "-" && !/^-\d+$|^-\d*\.\d+$/.test(s);

const parseCli = (argv) => {
  if (!argv.length) throw new Usage("missing command");
  const [cmd, ...rest] = argv;
  if (cmd === "-h" || (cmd.length > 2 && "--help".startsWith(cmd)))
    return { help: true };
  if (!Object.hasOwn(COMMANDS, cmd)) throw new Usage(`unknown command: ${cmd}`);
  const spec = COMMANDS[cmd];
  const a = { cmd, mark: [], context: 1, field: "updatedDate", json: false };
  const seen = new Set();
  const pos = [];
  for (let k = 0; k < rest.length; k += 1) {
    const arg = rest[k];
    if (arg === "--") {
      pos.push(...rest.slice(k + 1));
      break;
    }
    if (arg === "-h") return { help: true };
    if (!looksLikeOption(arg)) {
      pos.push(arg);
      continue;
    }
    if (!arg.startsWith("--") || arg === "--")
      throw new Usage(`unrecognized argument: ${arg}`);
    const eq = arg.indexOf("=");
    const opt = matchOpt(spec, eq === -1 ? arg : arg.slice(0, eq));
    if (opt === "--help") return { help: true };
    const kind = spec[opt];
    if (kind === "flag") {
      if (eq !== -1)
        throw new Usage(
          `${opt}: ignored explicit argument ${repr(arg.slice(eq + 1))}`,
        );
      a[camel(opt)] = true;
      continue;
    }
    let val = arg.slice(eq + 1);
    if (eq === -1) {
      k += 1;
      if (k >= rest.length || looksLikeOption(rest[k]))
        throw new Usage(`${opt}: expected one argument`);
      val = rest[k];
    }
    seen.add(opt);
    if (kind === "list") a.mark.push(val);
    else a[camel(opt)] = kind === "int" ? pyInt(val, opt) : val;
  }
  if (!pos.length) throw new Usage(`${cmd}: missing <post>`);
  if (pos.length > 1)
    throw new Usage(`unrecognized arguments: ${pos.slice(1).join(" ")}`);
  for (const r of REQUIRED[cmd] ?? [])
    if (!seen.has(r)) throw new Usage(`${cmd}: ${r} is required`);
  if (cmd === "show") {
    const units = UNITS.filter((u) => seen.has(u));
    if (units.length !== 1)
      throw new Usage(`show: exactly one of ${UNITS.join(" ")} is required`);
  }
  a.post = pos[0];
  return a;
};

const isFile = (p) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

const main = (argv) => {
  const a = parseCli(argv);
  if (a.help) return [USAGE, 0];
  if (a.cmd !== "log" && !isFile(a.post))
    throw new Usage(`no such file: ${a.post}`);
  if (a.cmd === "check" && !isFile(a.orig))
    throw new Usage(`no such file: ${a.orig}`);
  const run = {
    scan: cmdScan,
    show: cmdShow,
    diff: cmdDiff,
    apply: cmdApply,
    snap: cmdSnap,
    check: cmdCheck,
    stamp: cmdStamp,
    log: cmdLog,
  }[a.cmd];
  const r = run(a);
  return Array.isArray(r) ? r : [r, 0];
};

process.stdout.on("error", () => process.exit(0));
try {
  const [out, code] = main(process.argv.slice(2));
  if (out) process.stdout.write(`${out}\n`);
  process.exitCode = code;
} catch (e) {
  if (e instanceof Usage) {
    process.stderr.write(`${USAGE}\nerror: ${e.message}\n`);
    process.exitCode = 2;
  } else {
    process.stderr.write(
      `${e instanceof Fail ? e.message : `error: ${e.message}`}\n`,
    );
    process.exitCode = 1;
  }
}
