// proofscan.mjs black-box tests: spawn the CLI against fixtures in temp dirs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "scripts",
  "proofscan.mjs",
);
const lines = (...l) => `${l.join("\n")}\n`;

const tmpDirs = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "proofscan-test-"));
  tmpDirs.push(d);
  return d;
};
after(() => {
  for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true });
});

const put = (root, files) => {
  for (const [rel, content] of Object.entries(files)) {
    const f = path.join(root, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, content);
  }
  return root;
};
const run = (argv, { cwd, input, env } = {}) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...argv], {
    cwd,
    input: input ?? "",
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const fixture = (rel, content) => {
  const root = tmp();
  put(root, { [rel]: content });
  return { root, file: path.join(root, rel) };
};
const scanJson = (file, extra = [], opts = {}) => {
  const r = run(["scan", file, "--json", ...extra], opts);
  assert.equal(r.code, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const diff = (file, fixes) =>
  run(["diff", file], { input: JSON.stringify(fixes) });
const fx = (id, line, old, nw, extra = {}) => ({
  id,
  code: "SP",
  line,
  old,
  new: nw,
  ...extra,
});

const POST = lines(
  "---",
  'title: "A Tset Post"',
  "description: >",
  "  A folded",
  "  descripton",
  "summary: plain summary",
  "  continued here",
  "excerpt: [not, text]",
  "tags:",
  "  - alpha",
  "pubDate: 2020-01-02",
  "updatedDate: 2020-02-03",
  "draft: false",
  "---",
  'import Card from "../Card.astro";',
  "import {",
  "  Box,",
  '} from "../Box.astro";',
  "",
  "Intro text with teh the error and a [link](https://example.com/path) here.",
  "",
  "## Section One",
  "",
  'Some `inline code` and <Card title="Card Titel" href="/x" /> plus {expr.value} text.',
  "",
  "```js",
  "const recieve = 1;",
  "```",
  "",
  "- first item.",
  "- Second item",
  "",
);

// ---------- usage ----------

describe("usage", () => {
  const usage = (r, msg) => {
    assert.equal(r.code, 2);
    assert.match(r.stderr, /^usage: node proofscan\.mjs/);
    if (msg) assert.match(r.stderr, msg);
  };

  it("prints usage on help, one line per command within 160 chars", () => {
    for (const argv of [
      ["-h"],
      ["--help"],
      ["--he"],
      ["scan", "-h"],
      ["show", "x", "--help"],
      ["diff", "--h"],
    ]) {
      const r = run(argv);
      assert.equal(r.code, 0);
      assert.match(r.stdout, /^usage: /);
      for (const cmd of [
        "scan",
        "show",
        "diff",
        "apply",
        "snap",
        "check",
        "stamp",
      ])
        assert.match(r.stdout, new RegExp(`^  ${cmd} <post>`, "m"));
      for (const l of r.stdout.trimEnd().split("\n"))
        assert.ok([...l].length <= 160, l);
    }
  });

  it("rejects bad arguments with exit 2", () => {
    const { file } = fixture("p.mdx", POST);
    usage(run([]), /missing command/);
    usage(run(["frob", file]), /unknown command: frob/);
    usage(run(["scan"]), /missing <post>/);
    usage(run(["scan", file, "extra"]), /unrecognized arguments: extra/);
    usage(run(["scan", file, "--nope"]), /unrecognized argument: --nope/);
    usage(run(["scan", file, "-x"]), /unrecognized argument: -x/);
    usage(run(["scan", file, "--json=1"]), /ignored explicit argument/);
    usage(
      run(["scan", file, "--blog-dir"]),
      /--blog-dir: expected one argument/,
    );
    usage(run(["scan", file, "--blog-dir", "--json"]), /expected one argument/);
    usage(run(["show", file, "--"]), /exactly one of/);
    usage(
      run(["show", file]),
      /exactly one of --para --section --lines --around is required/,
    );
    usage(
      run(["show", file, "--para", "1", "--lines", "1-2"]),
      /exactly one of/,
    );
    usage(run(["show", file, "--para", "x"]), /--para: invalid int value: 'x'/);
    usage(run(["show", file, "--lines", "a-b"]), /--lines: invalid int value/);
    usage(run(["show", file, "--around", " , "]), /--around: no lines given/);
    usage(
      run(["show", file, "--around", "1,q"]),
      /--around: invalid int value/,
    );
    usage(
      run(["show", file, "--mark", "z", "--para", "20"]),
      /--mark: invalid int value/,
    );
    usage(run(["check", file]), /--orig is required/);
    usage(
      run([
        "check",
        file,
        "--orig",
        path.join(path.dirname(file), "missing.mdx"),
      ]),
      /no such file: .*missing\.mdx/,
    );
    usage(run(["stamp", file]), /--date is required/);
    usage(
      run(["scan", path.join(path.dirname(file), "none.mdx")]),
      /no such file/,
    );
    usage(run(["scan", path.dirname(file)]), /no such file/);
  });

  it("accepts --opt=value, unique prefixes, -- and negative numbers", () => {
    const { file } = fixture("p.mdx", POST);
    assert.equal(run(["scan", "--js", file]).code, 0);
    assert.equal(
      run(["show", file, "--lines=20-20", "--cont=0"]).stdout,
      "L20–20 · § (intro)\n" +
        "  20 │ Intro text with teh the error and a [link](https://example.com/path) here.\n",
    );
    assert.equal(run(["show", "--para", " 2_0 ", "--", file]).code, 0);
    const r = run(["show", file, "--para", "-5"]);
    assert.equal(r.code, 1);
    assert.equal(r.stderr, "L-5 out of range\n");
  });
});

// ---------- scan ----------

describe("scan", () => {
  it("reports a published post: status, frontmatter text, outline, text props, evidence", () => {
    const { root, file } = fixture("blog/p.mdx", POST);
    const j = scanJson(file);
    assert.equal(j.status, "published");
    assert.equal(j.slug, "p");
    assert.equal(j.pub_field, "pubDate");
    assert.equal(j.pub, "2020-01-02");
    assert.equal(j.updated_field, "updatedDate");
    assert.equal(j.updated, "2020-02-03");
    assert.deepEqual(j.raw_lines, [
      "L11: pubDate: 2020-01-02",
      "L12: updatedDate: 2020-02-03",
      "L13: draft: false",
    ]);
    assert.deepEqual(j.frontmatter_text, [
      [2, "title", "A Tset Post"],
      [4, "description", "A folded"],
      [5, "description", "descripton"],
      [6, "summary", "plain summary"],
      [7, "summary", "continued here"],
    ]);
    assert.deepEqual(j.text_props, [[24, "Card", "title", "Card Titel"]]);
    assert.deepEqual(j.outline, [
      { lines: [15, 21], section: "(intro)", words: 10 },
      { lines: [22, 33], section: "## Section One", words: 12 },
    ]);
    assert.equal(j.language.guess, "en");
    assert.equal(j.siblings, 0);
    assert.equal(
      j.in_scope_words,
      j.outline.reduce((a, o) => a + o.words, 0) + 10,
    );
    const text = run(["scan", file], { cwd: root });
    assert.equal(text.code, 0);
    assert.match(
      text.stdout,
      /^== status\n.*p\.mdx · slug p · published · today \d{4}-\d{2}-\d{2}\npub: pubDate=2020-01-02 · updated: updatedDate=2020-02-03\n/,
    );
    assert.match(text.stdout, /^ {2}L2 {4}frontmatter title: 3w$/m);
    assert.match(text.stdout, /^ {2}L24 {3}<Card title> 2w$/m);
    assert.match(text.stdout, /^ {2}L15–21 \(intro\) · 10w$/m);
    assert.match(
      text.stdout,
      /^ {2}list-end {6}period×1 \(L30\) · none×1 \(L31\) \| - → no siblings$/m,
    );
    assert.match(
      text.stdout,
      /^ {2}list-start {4}lower×1 \(L30\) · capital×1 \(L31\) \| - → no siblings$/m,
    );
  });

  it("finds mechanical evidence", () => {
    const { file } = fixture(
      "m.md",
      lines(
        "The the cat sat.",
        "Two  spaces here and a space , before.",
        "No space,after and end.Next one!!",
        "Dots.. are odd (open bracket",
        'and "odd quote and **bold here.',
        "| a  b | c,d |",
        "",
        "Balanced “quotes” and „low“ and ‘it’s’ fine.",
      ),
    );
    const j = scanJson(file);
    const kinds = j.mechanical.map(([k, l, m]) => `${k} ${l} ${m}`);
    assert.deepEqual(kinds, [
      'DOUBLE 1 "The the"',
      'PAIR 1 L1–6: () 1/0, " odd, ** odd',
      'SPACE 2 double space: "cat sat. Two  spaces here "',
      'SPACE 2 space before punctuation: " and a space , before. No "',
      'PUNCT 3 repeated punctuation: "end.Next one!! Dots.. are "',
      'SPACE 3 no space after comma: "re. No space,after and en"',
      'SPACE 3 no space after period: "fter and end.Next one!! D"',
      'PUNCT 4 repeated punctuation: "t one!! Dots.. are odd (op"',
    ]);
    assert.equal(j.status, "unknown");
    assert.equal(j.pub_field, null);
    const text = run(["scan", file]).stdout;
    assert.match(text, /^ {2}DOUBLE L1 {4}"The the"$/m);
    assert.match(text, /pub: None=None · updated: None=None/);
  });

  it("reports draft, scheduled and unknown posts", () => {
    const fm = (...body) => lines("---", ...body, "---", "", "Body text here.");
    const cases = [
      [fm("pubDate: 2020-01-01", "draft: true"), "draft"],
      [fm("pubDate: 2020-01-01", "draft: 'True'"), "draft"],
      [fm("pubDate: 2020-01-01", "published: false"), "draft"],
      [fm("pubDate: 2999-01-01"), "scheduled"],
      [fm('pubDate: "Jan 5, 2020"'), "published"],
      [fm("pubDate: 5 March 2020"), "published"],
      [fm("pubDate: 2020/3/5"), "published"],
      [fm("pubDate: 2020-W02-3"), "published"],
      [fm("pubDate: 2020W023"), "published"],
      [fm("pubDate: 2020-W02"), "published"],
      [fm("pubDate: 20200105"), "published"],
      [fm("pubDate: 2020-01-05T10:00:00Z"), "published"],
      [fm("pubDate: 2020-02-30"), "unknown"],
      [fm("pubDate: Feb 30 2020"), "unknown"],
      [fm("pubDate: 2021-W53-1"), "unknown"],
      [fm("pubDate: 2020-W53-1"), "published"],
      [fm("pubDate: 2020-W02-8"), "unknown"],
      [fm("pubDate: 2020-W012"), "unknown"],
      [fm("pubDate: 0000-01-01"), "unknown"],
      [fm("pubDate: soon"), "unknown"],
      [fm("pubDate: true", "date: 2020-01-01"), "published"],
    ];
    for (const [src, want] of cases) {
      const { file } = fixture("x.mdx", src);
      assert.equal(scanJson(file).status, want, src);
    }
    const { file } = fixture(
      "x.mdx",
      fm("pubDate: 2020-W02-3", "updated: true"),
    );
    const j = scanJson(file);
    assert.equal(j.pub, "2020-01-08");
    assert.equal(j.updated, "True");
  });

  it("reads notes: date field, no updatedDate, index slug", () => {
    const { file } = fixture(
      "notes/my-note/index.mdx",
      lines(
        "---",
        "title: Short note",
        "date: 2020-03-04",
        "---",
        "",
        "A short note body about things.",
      ),
    );
    const j = scanJson(file);
    assert.equal(j.slug, "my-note");
    assert.equal(j.pub_field, "date");
    assert.equal(j.updated_field, null);
    assert.equal(j.updated, null);
    assert.equal(j.status, "published");
    assert.deepEqual(j.frontmatter_text, [[2, "title", "Short note"]]);
  });

  it("guesses language", () => {
    const guess = (body) => scanJson(fixture("l.md", body).file).language;
    assert.equal(
      guess("Lorem ipsum dolor sit amet consectetur.\n").guess,
      "latin-other",
    );
    assert.deepEqual(guess("Здравей свят как си днес.\n"), {
      guess: "cyrillic",
      latin: 0,
      cyrillic: 100,
      en_stopwords: 0,
    });
    assert.equal(guess("Hello свят.\n").guess, "mixed");
    assert.deepEqual(guess("ab cd еф\n"), {
      guess: "mixed",
      latin: 67,
      cyrillic: 33,
      en_stopwords: 0,
    });
    assert.deepEqual(guess("a b c d е\n").latin, 80);
    assert.deepEqual(guess("a b c ж\n").latin, 75);
    assert.equal(guess("x\n".repeat(7) + "ж\n").latin, 88);
    assert.equal(guess("a b c d e f g ж\n").latin, 88);
  });

  it("counts conventions in the post", () => {
    const { file } = fixture(
      "c.md",
      lines(
        "# Big Title Here Now",
        "",
        'We analyze the color and the colour; it\'s “quoted” and "straight" and «guillemets» and „low“.',
        "Dashes — spaced, closed—dash, en – dash, double--hyphen, word - hyphen and ellipsis... and….",
        "We like apples, pears, and plums. Also red, green and blue. However, so far and wide.",
        "Things like, x, y and z. She’s fine. Then a, b or c here.",
        "",
        "## a sentence case heading",
        "",
        "1. Item one;",
        "2. item two:",
        "  continued line",
        "3. `code` item",
        "",
        "Text after.",
      ),
    );
    const conv = Object.fromEntries(
      scanJson(file).conventions.map((r) => [r.key, r]),
    );
    assert.deepEqual(conv.variant.post, { US: [3, 3], UK: [3] });
    assert.equal(conv.variant.post_dominant, "US");
    assert.deepEqual(conv["serial-comma"].post, { yes: [5], no: [5, 6] });
    assert.deepEqual(conv.quotes.post, {
      straight: [3],
      guillemets: [3],
      curly: [3],
      "low-high": [3],
    });
    assert.equal(conv.quotes.post_dominant, null);
    assert.deepEqual(conv.apostrophe.post, { straight: [3], curly: [6] });
    assert.deepEqual(conv.dash.post, {
      "em-spaced": [4],
      "em-closed": [4],
      "en-spaced": [4],
      "double-hyphen": [4],
      "spaced-hyphen": [4],
    });
    assert.deepEqual(conv.ellipsis.post, { dots: [4], char: [4] });
    assert.deepEqual(conv["heading-case"].post, { title: [1], sentence: [8] });
    assert.deepEqual(conv["list-end"].post, { other: [10, 11], none: [13] });
    assert.deepEqual(conv["list-start"].post, { capital: [10], lower: [11] });
    assert.equal(conv.variant.verdict, "no siblings");
  });

  it("compares conventions and casing with --blog-dir siblings", () => {
    const sib = (n, extra = "") =>
      lines(
        "---",
        `title: Sib ${n}`,
        "pubDate: 2020-01-01",
        "---",
        "",
        `We use the color red and JavaScript and GitHub here ${extra}.`,
      );
    const root = tmp();
    put(root, {
      "blog/a.mdx": sib(1),
      "blog/b.mdx": sib(2),
      "blog/sub/c.md": sib(3),
      "blog/d.mdx": sib(4, "and the colour"),
      "blog/_draft.mdx": sib(5),
      "blog/bad.mdx": Buffer.from([0x2d, 0x2d, 0x2d, 0x0a, 0xff, 0xfe]),
      "blog/notes.txt": "skip",
      "blog/ru.mdx": lines("Здравей свят как си днес и утре."),
      "me/post.mdx": lines(
        "---",
        "title: Me",
        "pubDate: 2020-01-01",
        "---",
        "",
        "The colour is javascript and Github and javascript, see.",
      ),
    });
    fs.symlinkSync(
      path.join(root, "blog", "sub"),
      path.join(root, "blog", "linked"),
    );
    fs.symlinkSync(
      path.join(root, "nowhere.mdx"),
      path.join(root, "blog", "broken.mdx"),
    );
    const me = path.join(root, "me", "post.mdx");
    fs.symlinkSync(me, path.join(root, "blog", "me.mdx"));
    const j = scanJson(me, ["--blog-dir", path.join(root, "blog")]);
    assert.equal(j.siblings, 6);
    const conv = Object.fromEntries(j.conventions.map((r) => [r.key, r]));
    assert.deepEqual(conv.variant.siblings, { US: 3, UK: 1 });
    assert.equal(conv.variant.verdict, "convention US (3/4 posts)");
    assert.equal(conv.quotes.verdict, "insufficient (0 posts)");
    assert.deepEqual(
      j.case.map((c) => [c.word, c.post, c.sibling_dominant]),
      [
        ["github", { Github: [6] }, "GitHub"],
        ["javascript", { javascript: [6, 6] }, "JavaScript"],
      ],
    );
    const text = run([
      "scan",
      me,
      "--blog-dir",
      path.join(root, "blog"),
    ]).stdout;
    assert.match(
      text,
      /^ {2}github: post Github×1 \(L6\) · siblings GitHub 4 · Github 1 → GitHub$/m,
    );
    assert.match(
      text,
      /^ {2}javascript: post javascript×2 \(L6\) · siblings JavaScript 4 · javascript 1 → JavaScript$/m,
    );
    assert.match(
      text,
      /^ {2}variant {7}UK×1 \(L6\) \| US 3 · UK 1 → convention US \(3\/4 posts\)$/m,
    );
    assert.match(text, /== conventions · 6 siblings/);
    const empty = scanJson(me, ["--blog-dir", ""]);
    assert.equal(empty.siblings, 0);
  });

  it("reports mixed verdicts and in-post casing variants", () => {
    const root = tmp();
    const body = (q) => lines("Plain text with ", q, ".");
    put(root, {
      "b/1.md": body('"a" and "b"'),
      "b/2.md": body('"a" and "b"'),
      "b/3.md": body("“a” and “b”"),
      "b/4.md": body("“a” and “b”"),
      "p.md": lines(
        "We like Docker and docker and DOCKER here.",
        "",
        "Docker starts a line.",
        "",
        "Use the Docker image.",
      ),
      "q.md": lines("We like Kubectl here."),
      "k/1.md": lines("Use kubectl now."),
      "k/2.md": lines("Use kubectl now."),
      "k/3.md": lines("Use kubectl now."),
    });
    const k = scanJson(path.join(root, "q.md"), [
      "--blog-dir",
      path.join(root, "k/"),
    ]);
    assert.deepEqual(k.case, [
      {
        word: "kubectl",
        post: { Kubectl: [1] },
        siblings: { kubectl: 3 },
        sibling_dominant: "kubectl",
      },
    ]);
    const self = scanJson(path.join(root, "k", "1.md"), [
      "--blog-dir",
      path.join(root, "k"),
    ]);
    assert.equal(self.siblings, 2);
    const j = scanJson(path.join(root, "p.md"), [
      "--blog-dir",
      path.join(root, "b"),
    ]);
    assert.equal(
      j.conventions.find((r) => r.key === "quotes").verdict,
      "mixed",
    );
    assert.deepEqual(j.case[0], {
      word: "docker",
      post: { Docker: [1, 5], docker: [1], DOCKER: [1] },
      siblings: {},
      sibling_dominant: null,
    });
    assert.match(
      run(["scan", path.join(root, "p.md")]).stdout,
      /^ {2}docker: post Docker×2 \(L1,5\) · docker×1 \(L1\) · DOCKER×1 \(L1\) · siblings -$/m,
    );
  });

  it("scans an .astro page: script strings, template text, protected code", () => {
    const astro = lines(
      "---",
      'import Layout from "../layouts/Layout.astro";',
      "const items = ['First item text', 'Second item', 'btn-primary'];",
      'const meta = { title: "About this site", href: "/about", "quoted": "Quoted value here" };',
      'const { heading = "Default heading" } = Astro.props;',
      "const re = /it's/g; const tpl = `not ${copy} text`;",
      "const n = 3 / 2; // it's a comment",
      "/* block it's */",
      "const label = cond ? 'Yes it is' : 'No it is not';",
      'call("Not this one");',
      "const broken = 'unterminated",
      "---",
      '<Layout title="Page Titel" class="mx-auto" data-x="Data text" aria-label="Close menu" foo="Copy like text" bar="x-y">',
      '  <h1 {...spread} hidden note={"Note text here"} alt={cond ? "Alt yes" : "Alt no"}>Welcome to teh site</h1>',
      "  <p>{flag && 'Shown text here'} {list.map((x) => <li>{x}</li>)}</p>",
      '  <img src="/a.png" alt="An image" sizes="100vw" title=\'Single quoted\' empty="" loose=value />',
      "  <script>const s = 'it is code';</script>",
      "  <style>.a { color: red; }</style>",
      '  <a href="https://example.com">a link</a> <b x="not closed>',
      "</Layout>",
    );
    const { root, file } = fixture("src/pages/about.astro", astro);
    const j = scanJson("src/pages/about.astro", [], { cwd: root });
    assert.equal(j.status, "page");
    assert.equal(j.slug, "src-pages-about");
    assert.equal(j.pub, null);
    assert.deepEqual(j.raw_lines, []);
    assert.deepEqual(j.frontmatter_text, [
      [3, "array item", "First item text"],
      [3, "array item", "Second item"],
      [4, "title", "About this site"],
      [4, "value", "Quoted value here"],
      [5, "default heading", "Default heading"],
    ]);
    assert.deepEqual(j.text_props, [
      [13, "Layout", "title", "Page Titel"],
      [13, "Layout", "aria-label", "Close menu"],
      [13, "Layout", "foo", "Copy like text"],
      [14, "{}", "string", "Note text here"],
      [14, "{}", "string", "Alt yes"],
      [14, "{}", "string", "Alt no"],
      [16, "img", "alt", "An image"],
      [16, "img", "title", "Single quoted"],
      [15, "{}", "string", "Shown text here"],
    ]);
    assert.deepEqual(j.outline, [
      { lines: [13, 21], section: "(intro)", words: 31 },
    ]);
    assert.ok(fs.existsSync(file));
    const outside = scanJson("pages/about.astro", [], {
      cwd: path.join(root, "src"),
    });
    assert.equal(outside.slug, "pages-about");
  });
});

// ---------- show ----------

describe("show", () => {
  const { file } = fixture("s.mdx", POST);

  it("shows a paragraph, a fenced block, a heading and frontmatter lines", () => {
    assert.equal(
      run(["show", file, "--para", "20", "--context", "1", "--mark", "20"])
        .stdout,
      lines(
        "L20–20 · § (intro)",
        "  19 ┆",
        "▸ 20 │ Intro text with teh the error and a [link](https://example.com/path) here.",
        "  21 ┆",
      ),
    );
    assert.equal(
      run(["show", file, "--para", "27", "--context", "0"]).stdout,
      lines(
        "L26–28 · § Section One",
        "  26 │ ```js",
        "  27 │ const recieve = 1;",
        "  28 │ ```",
      ),
    );
    assert.equal(
      run(["show", file, "--para", "22", "--context", "0"]).stdout,
      lines("L22–22 · § Section One", "  22 │ ## Section One"),
    );
    assert.equal(
      run(["show", file, "--para", "2", "--context", "0"]).stdout,
      lines("L2–2 · § (frontmatter)", '  2 │ title: "A Tset Post"'),
    );
    assert.equal(
      run(["show", file, "--para", "31", "--context", "0"]).stdout,
      lines(
        "L30–31 · § Section One",
        "  30 │ - first item.",
        "  31 │ - Second item",
      ),
    );
  });

  it("fails on blank or out-of-range lines", () => {
    const blank = run(["show", file, "--para", "19"]);
    assert.equal(blank.code, 1);
    assert.equal(
      blank.stderr,
      "L19 is blank — pass a line inside the paragraph\n",
    );
    assert.equal(
      run(["show", file, "--para", "0"]).stderr,
      "L0 out of range\n",
    );
    assert.equal(run(["show", file, "--para", "99"]).code, 1);
  });

  it("shows sections", () => {
    const r = run(["show", file, "--section", "24", "--context", "0"]);
    assert.equal(r.stdout.split("\n")[0], "L22–31 · § Section One");
    const intro = run(["show", file, "--section", "16", "--context", "0"]);
    assert.equal(intro.stdout.split("\n")[0], "L20–20 · § (intro)");
    const nested = fixture(
      "n.md",
      lines(
        "# Top",
        "",
        "text",
        "",
        "## Sub",
        "",
        "more",
        "",
        "# Next",
        "",
        "end",
      ),
    );
    assert.equal(
      run([
        "show",
        nested.file,
        "--section",
        "3",
        "--context",
        "0",
      ]).stdout.split("\n")[0],
      "L1–7 · § Top",
    );
    assert.equal(
      run([
        "show",
        nested.file,
        "--section",
        "6",
        "--context",
        "0",
      ]).stdout.split("\n")[0],
      "L5–7 · § Sub",
    );
  });

  it("shows explicit ranges and clusters --around", () => {
    assert.equal(
      run(["show", file, "--lines", "31-29", "--mark", "30-"]).stdout,
      lines(
        "L29–31 · § Section One",
        "  28 ┆ ```",
        "  29 │",
        "▸ 30 │ - first item.",
        "  31 │ - Second item",
        "  32 ┆",
      ),
    );
    assert.equal(
      run(["show", file, "--lines", "40"]).stdout,
      lines("L40–32 · § Section One"),
    );
    assert.equal(
      run(["show", file, "--around", "20,22, 30,", "--context", "0"]).stdout,
      lines(
        "L20–22 · § (intro)",
        "▸ 20 │ Intro text with teh the error and a [link](https://example.com/path) here.",
        "  21 │",
        "▸ 22 │ ## Section One",
        "  ⋮",
        "L30–30 · § Section One",
        "▸ 30 │ - first item.",
      ),
    );
  });

  it("reads files without a trailing newline", () => {
    const { file: f } = fixture("t.md", "# T\n\nOne line");
    assert.equal(
      run(["show", f, "--lines", "1-9", "--context", "0"]).stdout,
      lines("L1–3 · § T", "  1 │ # T", "  2 │", "  3 │ One line"),
    );
  });
});

// ---------- diff ----------

describe("diff", () => {
  it("prints a word diff per valid fix and ERROR rows", () => {
    const { file } = fixture("d.mdx", POST);
    const fixes = [
      fx("PR-01", 20, "teh the", "the", { why: "typo" }),
      fx("PR-02", 2, "Tset", "Test", { code: "SP" }),
      fx("PR-03", 5, "descripton", "description"),
      fx("PR-04", 30, "first item.", "First item."),
      fx("PR-05", 24, "Card Titel", "Card Title"),
    ];
    const r = diff(file, fixes);
    assert.equal(r.code, 0, r.stdout);
    assert.equal(
      r.stdout,
      lines(
        "PR-01 L20   SP    Intro text with[- teh-] the error and a [link](https://example.com/path) …  — typo",
        'PR-02 L2    SP    title: "A [-Tset-]{+Test+} Post"',
        "PR-03 L5    SP      [-descripton-]{+description+}",
        "PR-04 L30   SP    - [-first-]{+First+} item.",
        'PR-05 L24   SP    … `inline code` and <Card title="Card [-Titel-]{+Title+}" href="/x" /> plus {expr.value} text.',
      ),
    );
  });

  it("refuses protected text and malformed fixes", () => {
    const { file } = fixture("d.mdx", POST);
    const fixes = [
      fx("E1", 27, "recieve", "receive"),
      fx("E2", 24, "inline code", "inline-code"),
      fx("E3", 20, "example.com", "example.org"),
      fx("E4", 15, "Card from", "Cards from"),
      fx("E5", 24, "expr.value", "expr.val"),
      fx("E6", 24, 'href="/x"', 'href="/y"'),
      fx("E7", 10, "alpha", "beta"),
      fx("E8", 11, "2020", "2021"),
      fx("E9", 8, "text", "txt"),
      fx("E10", 20, "link](https", "link] (https"),
      fx("E11", 24, "and <Card", "and the <Card"),
      { id: "E12", code: "XX", line: 1, old: "a", new: "b" },
      { id: "E13", code: null, line: 1, old: "a", new: "b" },
      fx("E14", 0, "a", "b"),
      fx("E15", 1.5, "a", "b"),
      fx("E16", 2, 5, "b"),
      fx("E17", 2, "", "b"),
      fx("E18", 2, "Post", "Post"),
      fx("E19", 2, "nothing here", "x"),
      fx("E20", 30, "i", "I"),
      { id: "E21", code: "SP", line: 2 },
      fx("E1", 2, "Tset", "Test"),
      { code: "SP", line: 2, old: "Tset", new: "Test" },
      { code: "SP", line: 2, old: "Tset", new: "Test" },
      fx(
        "E22",
        20,
        "a [link](https://example.com/path) here",
        "the [link](https://example.com/path) here",
      ),
      fx("E23", 20, "a [link](https://example.com/path) here", "the link here"),
      fx(
        "E24",
        24,
        '<Card title="Card Titel" href="/x" /> plus',
        '<Card title="Card Titel" href="/y" /> plus',
      ),
    ];
    const r = diff(file, fixes);
    assert.equal(r.code, 1);
    const out = r.stdout.split("\n");
    const errors = Object.fromEntries(
      out
        .filter((l) => / ERROR /.test(l))
        .map((l) => [
          l.split(/\s+/)[0] + (l.includes("duplicate") ? "!" : ""),
          l.replace(/^\S+\s+ERROR /, ""),
        ]),
    );
    assert.match(
      errors.E1,
      /cuts protected text '```js\\nconst recieve = 1;\\n```\\n'/,
    );
    assert.match(errors.E2, /cuts protected text/);
    assert.match(errors.E3, /cuts protected text/);
    assert.match(
      errors.E4,
      /cuts protected text 'draft: false\\n---\\nimport Card/,
    );
    assert.match(errors.E5, /cuts protected text '\{expr.value\}'/);
    assert.match(errors.E6, /cuts protected text/);
    assert.match(errors.E7, /cuts protected text/);
    assert.match(errors.E8, /cuts protected text/);
    assert.match(errors.E9, /cuts protected text/);
    assert.match(errors.E10, /cuts protected text/);
    assert.match(errors.E11, /cuts protected text/);
    assert.equal(
      errors.E12,
      "unknown code XX (∈ SP PU CAP SVA PAA FRAG RUN MOD HOM PREP ART TENSE WORD FMT TONE)",
    );
    assert.match(errors.E13, /^unknown code None/);
    assert.equal(errors.E14, "line out of range");
    assert.equal(errors.E15, "line out of range");
    assert.equal(errors.E16, "old and new must be strings");
    assert.equal(errors.E17, "empty old — include an anchor word");
    assert.equal(errors.E18, "old == new");
    assert.equal(
      errors.E19,
      `old not found starting on L2: 'title: "A Tset Post"'`,
    );
    assert.equal(errors.E20, "ambiguous: 2 matches start on L30 — extend old");
    assert.equal(errors.E21, "missing field old");
    assert.equal(errors["E1!"], "duplicate id");
    assert.equal(errors["?!"], "duplicate id");
    assert.equal(
      errors.E23,
      "changes protected text '(https://example.com/path)'",
    );
    assert.equal(errors.E24, `changes protected text '" href="/x" />'`);
    assert.ok(
      out.some((l) => l.startsWith("E22 ") && l.includes("[-a-]{+the+}")),
    );
    assert.ok(out.includes("?   ERROR missing field id"));
  });

  it("handles stdin shapes: object, empty list, bad JSON, non-objects", () => {
    const { file } = fixture("d.mdx", POST);
    const one = run(["diff", file], {
      input: JSON.stringify(fx("A", 2, "Tset", "Test")),
    });
    assert.equal(
      one.stdout,
      lines('A  L2    SP    title: "A [-Tset-]{+Test+} Post"'),
    );
    const empty = run(["diff", file], { input: "[]" });
    assert.deepEqual([empty.code, empty.stdout], [0, ""]);
    const bad = run(["diff", file], { input: "{nope" });
    assert.equal(bad.code, 1);
    assert.match(bad.stderr, /^fixes JSON on stdin: /);
    for (const input of ["5", "[1]", "[[]]", "null"]) {
      const r = run(["diff", file], { input });
      assert.equal(r.code, 1);
      assert.equal(
        r.stderr,
        "fixes JSON on stdin: expected a fix object or a list of them\n",
      );
    }
  });

  it("renders multi-line, whitespace and long-context diffs", () => {
    const long =
      "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen";
    const { file } = fixture(
      "w.md",
      lines(
        `${long} alpha ${long} omega end`,
        "split line",
        "ends here",
        "a-b-c-d-e-f-g-h-i-j-k-l-m-n alpha a-b-c-d-e-f-g-h-i-j-k-l-m-n omega",
        "x  y",
        "under_score word",
      ),
    );
    const r = diff(file, [
      fx("A", 1, "alpha", "Alpha"),
      {
        ...fx("B", 1, "alpha", "ALPHA"),
        id: "B",
        line: 1,
        old: `alpha ${long} omega`,
        new: `Alpha ${long} Omega`,
      },
      fx("C", 2, "line\nends", "line ends"),
      fx(
        "D",
        4,
        "alpha a-b-c-d-e-f-g-h-i-j-k-l-m-n omega",
        "Alpha a-b-c-d-e-f-g-h-i-j-k-l-m-n Omega",
      ),
      fx("E", 5, "x  y", "x y"),
      fx("F", 5, "x  y", "x-y"),
      fx("G", 6, "under_score word", "under_score words"),
      fx("H", 2, "split line", "split"),
    ]);
    assert.equal(
      r.stdout,
      lines(
        "A  L1    SP    … ten eleven twelve thirteen fourteen fifteen [-alpha-]{+Alpha+} one two three four five six …",
        "B  L1    SP    … ten eleven twelve thirteen fourteen fifteen [-alpha-]{+Alpha+} one two three four five six … ten eleven twelve thirteen fourteen fifteen [-omega-]{+Omega+} end",
        'C  L2    SP    split line[-"⏎ "-]{+" "+}ends here',
        "D  L4    SP    a-b-c-d-e-f-g-h-i-j-k-l-m-n [-alpha-]{+Alpha+} a-b-c-d-e-f-g-h-i-j-k-l-m-n … a-b-c-d-e-f-g-h-i-j-k-l-m-n [-omega-]{+Omega+}",
        'E  L5    SP    x[-"  "-]{+" "+}y',
        'F  L5    SP    x[-"  "-]{+"-"+}y',
        "G  L6    SP    underscore [-word-]{+words+}",
        "H  L2    SP    split[- line-]",
      ),
    );
  });

  it("validates .astro fixes inside one editable span", () => {
    const astro = lines(
      "---",
      "const items = ['First item tetx', 'Second item'];",
      "---",
      '<h1 title="Page Titel">Welcome to teh site</h1>',
      "<p>Two words {expr} more words</p>",
      '<p>Escaped "quote" and it\\\'s</p>',
      "<p title='Esc \\'quote\\' here'>x</p>",
    );
    const { file } = fixture("a.astro", astro);
    const r = diff(file, [
      fx("A1", 2, "tetx", "text"),
      fx("A2", 4, "Titel", "Title"),
      fx("A3", 4, "teh", "the"),
      fx("A4", 2, "items", "things"),
      fx("A5", 4, 'Titel">Welcome', 'Title">Welcome'),
      fx("A6", 5, "words {expr} more", "words {expr} many"),
      fx("A7", 7, "Esc \\'quote", "Esc \\'quotes"),
      fx("A8", 7, "here", "there"),
    ]);
    assert.equal(r.code, 1);
    const out = r.stdout.split("\n");
    for (const ok of ["A1", "A2", "A3"])
      assert.ok(
        out.some((l) => l.startsWith(`${ok} `) && !l.includes("ERROR")),
        ok,
      );
    for (const bad of ["A4", "A5", "A6", "A7", "A8"])
      assert.ok(
        out.some((l) => l.startsWith(`${bad} ERROR cuts protected text`)),
        bad,
      );
  });
});

// ---------- apply ----------

describe("apply", () => {
  it("writes picked fixes and reports line deltas", () => {
    const { file } = fixture("a.mdx", POST.replaceAll("\n", "\r\n"));
    const fixes = [
      fx("A", 20, "teh the", "the"),
      fx("B", 2, "Tset", "Test"),
      fx("C", 30, "first item.", "first\nitem."),
      fx("D", 31, "Second", "Other"),
      fx("Z", 2, "nothing", "x"),
    ];
    const r = run(["apply", file, "--ids", " B, A ,C,D,"], {
      input: JSON.stringify(fixes),
    });
    assert.equal(r.code, 0, r.stdout);
    assert.equal(
      r.stdout,
      "applied: B (L2→L2), A (L20→L20), C (L30→L30), D (L31→L32) · line delta +1\n",
    );
    const text = fs.readFileSync(file, "utf8");
    assert.ok(text.includes('title: "A Test Post"\r\n'));
    assert.ok(text.includes("Intro text with the error"));
    assert.ok(text.includes("- first\r\nitem.\r\n- Other item"));
  });

  it("joins lines with a negative delta", () => {
    const { file } = fixture("j.md", lines("one line", "two line"));
    const r = run(["apply", file], {
      input: JSON.stringify([fx("J", 1, "line\ntwo", "line two")]),
    });
    assert.equal(r.stdout, "applied: J (L1→L1) · line delta -1\n");
    assert.equal(fs.readFileSync(file, "utf8"), lines("one line two line"));
    const none = run(["apply", file, "--ids", ""], { input: "[]" });
    assert.equal(none.stdout, "applied:  · line delta +0\n");
  });

  it("writes nothing on any error", () => {
    const { file } = fixture("a.mdx", POST);
    const before = fs.readFileSync(file, "utf8");
    const fixes = [
      fx("A", 20, "teh the", "the"),
      fx("B", 20, "the error", "an error"),
      fx("C", 27, "recieve", "receive"),
      fx("A", 2, "x", "y"),
    ];
    const r = run(["apply", file, "--ids", "A,B,C,Q"], {
      input: JSON.stringify(fixes),
    });
    assert.equal(r.code, 1);
    assert.equal(
      r.stdout,
      lines(
        "C ERROR cuts protected text '```js\\nconst recieve = 1;\\n```\\n' — move the boundary of old",
        "A ERROR duplicate id",
        "Q ERROR id not in fixes",
        "B ERROR overlaps A — pick one",
        "nothing written",
      ),
    );
    assert.equal(fs.readFileSync(file, "utf8"), before);
  });
});

// ---------- snap / check ----------

describe("snap and check", () => {
  it("copies the post to <tmpdir>/blog-proofreader", () => {
    const tdir = tmp();
    const { file } = fixture("blog/my-post/index.mdx", POST);
    const r = run(["snap", file], { env: { TMPDIR: tdir } });
    assert.equal(r.code, 0);
    const dst = r.stdout.trim();
    assert.match(dst, /\/blog-proofreader\/my-post\.\d{8}-\d{6}\.mdx$/);
    assert.equal(
      fs.realpathSync(path.dirname(dst)),
      fs.realpathSync(path.join(tdir, "blog-proofreader")),
    );
    assert.equal(fs.readFileSync(dst, "utf8"), POST);
    assert.ok(
      Math.abs(fs.statSync(dst).mtimeMs - fs.statSync(file).mtimeMs) < 1,
    );
  });

  it("checks protected text, updatedDate and changed tokens", () => {
    const { root, file } = fixture("c.mdx", POST);
    const orig = path.join(root, "orig.mdx");
    fs.copyFileSync(file, orig);
    assert.equal(
      run(["check", file, "--orig", orig]).stdout,
      lines(
        "lines: 33 → 33",
        "protected: identical (12 segments)",
        "updatedDate: unchanged",
        "changed tokens: 0 of 41 (0.0%) on 0 lines",
      ),
    );
    run(["apply", file], {
      input: JSON.stringify([
        fx("A", 20, "teh the", "the"),
        fx("B", 30, "first item.", "first\nitem"),
      ]),
    });
    run(["stamp", file, "--date", "2026-01-01"]);
    const ok = run(["check", file, "--orig", orig]);
    assert.equal(ok.code, 0);
    assert.equal(
      ok.stdout,
      lines(
        "lines: 33 → 34",
        "protected: identical (12 segments)",
        "updatedDate: updatedDate: 2020-02-03 → updatedDate: 2026-01-01",
        "changed tokens: 2 of 41 (4.9%) on 2 lines",
        "  L20 −1 +0 · L30 −1 +0",
      ),
    );
    fs.writeFileSync(
      file,
      fs
        .readFileSync(file, "utf8")
        .replace("const recieve", "const receive")
        .replace("{expr.value}", "{expr.val}"),
    );
    const bad = run(["check", file, "--orig", orig]);
    assert.equal(bad.code, 1);
    assert.match(bad.stdout, /^protected: 1 differences$/m);
    assert.match(
      bad.stdout,
      /^ {2}orig L24 '\{expr\.value\}' \| L26 '```js\\nconst recieve = 1;\\n```\\n' → now L24 '\{expr\.val\}' \| L26 '```js\\nconst receive/m,
    );
  });

  it("reports added, removed and tail token changes", () => {
    const { root, file } = fixture("t.md", lines("Alpha beta.", "", "`code`"));
    const orig = path.join(root, "o.md");
    fs.copyFileSync(file, orig);
    fs.writeFileSync(
      file,
      lines("Alpha beta.", "", "`code` `more`", "", "Gamma"),
    );
    const r = run(["check", file, "--orig", orig]);
    assert.equal(r.code, 1);
    assert.match(r.stdout, /orig - → now L3 '`more`'/);
    assert.match(
      r.stdout,
      /changed tokens: 1 of 3 \(33\.3%\) on 1 lines\n {2}L5 −0 \+1/,
    );
    fs.writeFileSync(file, lines("Alpha", "", "`code`"));
    assert.match(
      run(["check", file, "--orig", orig]).stdout,
      /changed tokens: 2 of 3 \(66\.7%\) on 1 lines\n {2}L1 −2 \+0\n$/,
    );
    fs.writeFileSync(file, "`code`\n");
    assert.match(
      run(["check", file, "--orig", orig]).stdout,
      /changed tokens: 3 of 3 \(100\.0%\) on 1 lines\n {2}L1 −3 \+0\n$/,
    );
    const pure = fixture("p.md", lines("Alpha beta.", "Gamma."));
    const porig = path.join(pure.root, "o.md");
    fs.copyFileSync(pure.file, porig);
    fs.writeFileSync(pure.file, lines("Alpha beta", "Gamma."));
    assert.match(
      run(["check", pure.file, "--orig", porig]).stdout,
      /changed tokens: 1 of 5 \(20\.0%\) on 1 lines\n {2}L1 −1 \+0\n$/,
    );
    const many = fixture(
      "q.md",
      lines(...Array.from({ length: 400 }, (_, i) => (i ? "x" : "a b"))),
    );
    const morig = path.join(many.root, "o.md");
    fs.copyFileSync(many.file, morig);
    fs.writeFileSync(
      many.file,
      lines(...Array.from({ length: 400 }, (_, i) => (i ? "x" : "a"))),
    );
    assert.match(
      run(["check", many.file, "--orig", morig]).stdout,
      /\(0\.2%\)/,
    );
    const three = fixture(
      "r.md",
      lines(...Array.from({ length: 400 }, (_, i) => (i ? "x" : "a b c d"))),
    );
    fs.copyFileSync(three.file, morig);
    fs.writeFileSync(
      three.file,
      lines(...Array.from({ length: 400 }, (_, i) => (i ? "x" : "a"))),
    );
    assert.match(
      run(["check", three.file, "--orig", morig]).stdout,
      /\(0\.7%\)/,
    );
  });

  it("shows updatedDate added and removed", () => {
    const { root, file } = fixture(
      "u.mdx",
      lines("---", "pubDate: 2020-01-01", "---", "", "Body."),
    );
    const orig = path.join(root, "o.mdx");
    fs.copyFileSync(file, orig);
    run(["stamp", file, "--date", "2026-01-01"]);
    assert.match(
      run(["check", file, "--orig", orig]).stdout,
      /^updatedDate: absent → updatedDate: 2026-01-01$/m,
    );
    assert.match(
      run(["check", orig, "--orig", file]).stdout,
      /^updatedDate: updatedDate: 2026-01-01 → absent$/m,
    );
  });
});

// ---------- stamp ----------

describe("stamp", () => {
  const stamp = (src, args, rel = "s.mdx") => {
    const { file } = fixture(rel, src);
    const r = run(["stamp", file, ...args]);
    return { ...r, text: fs.readFileSync(file, "utf8") };
  };

  it("overwrites an existing updated-date line in place", () => {
    const r = stamp(
      lines(
        "---",
        "pubDate: 2020-01-01",
        "updated:  '2020-02-02'",
        "---",
        "Body",
      ),
      ["--date", "2026-03-04"],
    );
    assert.equal(
      r.stdout,
      "L3 updated:  '2026-03-04' (was: updated:  '2020-02-02')\n",
    );
    assert.equal(
      r.text,
      lines(
        "---",
        "pubDate: 2020-01-01",
        "updated:  '2026-03-04'",
        "---",
        "Body",
      ),
    );
  });

  it("inserts after the date line, mirroring quoting and format", () => {
    const cases = [
      ['pubDate: "Jan 5 2020"', 'updatedDate: "Mar 04 2026"'],
      ["date: March 5, 2020", "updatedDate: March 04, 2026"],
      ["pubDate: 5 Jan 2020", "updatedDate: 04 Mar 2026"],
      ["pubDate: 2020/01/05", "updatedDate: 2026/03/04"],
      ["pubDate:2020-01-05T10:00:00Z", "updatedDate: 2026-03-04"],
    ];
    for (const [pub, want] of cases) {
      const r = stamp(lines("---", "title: T", pub, "---", "Body"), [
        "--date",
        "2026-03-04",
      ]);
      assert.equal(r.code, 0);
      assert.equal(r.stdout, `L4 ${want} (inserted)\n`);
      assert.equal(r.text, lines("---", "title: T", pub, want, "---", "Body"));
    }
    const named = stamp(lines("---", "date: 2020-01-01", "---"), [
      "--date",
      "20260304",
      "--field",
      "lastModified",
    ]);
    assert.equal(named.stdout, "L3 lastModified: 2026-03-04 (inserted)\n");
    const week = stamp(lines("---", "date: 2020-01-01", "---"), [
      "--date",
      "2026-W10-3",
    ]);
    assert.equal(week.stdout, "L3 updatedDate: 2026-03-04 (inserted)\n");
    const crlf = stamp(
      lines("---", "date: 2020-01-01", "---", "x").replaceAll("\n", "\r\n"),
      ["--date", "2026-03-04"],
    );
    assert.equal(
      crlf.text,
      "---\r\ndate: 2020-01-01\r\nupdatedDate: 2026-03-04\r\n---\r\nx\r\n",
    );
  });

  it("refuses bad dates, .astro, no frontmatter, no date line", () => {
    const fail = (r, msg) => {
      assert.equal(r.code, 1);
      assert.equal(r.stderr, `${msg}\n`);
    };
    fail(
      stamp(lines("---", "date: 2020-01-01", "---"), ["--date", "2026-02-30"]),
      "--date must be YYYY-MM-DD",
    );
    fail(
      stamp(lines("---", "date: 2020-01-01", "---"), ["--date", "26-01-01"]),
      "--date must be YYYY-MM-DD",
    );
    fail(
      stamp(
        lines("---", "const a = 1;", "---", "<p>x</p>"),
        ["--date", "2026-01-01"],
        "p.astro",
      ),
      ".astro target has no updatedDate",
    );
    fail(
      stamp(lines("No frontmatter."), ["--date", "2026-01-01"]),
      "no frontmatter",
    );
    fail(
      stamp(lines("---", "title: T", "---"), ["--date", "2026-01-01"]),
      "no date line to mirror (pubDate|date|publishDate|published|pubdate)",
    );
  });
});

// ---------- parsing edge cases ----------

describe("parsing", () => {
  it("protects frontmatter non-text, nested keys and block scalars", () => {
    const { file } = fixture(
      "f.mdx",
      lines(
        "---",
        "title: 'Single quoted'",
        "subtitle: |",
        "  Literal line",
        "",
        "  second para",
        "description:",
        "  indented continuation",
        "  - list",
        "seo:",
        "  ogTitle: Nested title",
        "  key: value",
        "imageAlt: &anchor Anchored",
        "label:",
        "caption: x",
        "  sub: y",
        "---",
        "Body.",
      ),
    );
    const j = scanJson(file);
    assert.deepEqual(j.frontmatter_text, [
      [2, "title", "Single quoted"],
      [4, "subtitle", "Literal line"],
      [6, "subtitle", "second para"],
      [8, "description", "indented continuation"],
      [11, "ogTitle", "Nested title"],
      [15, "caption", "x"],
    ]);
    const r = diff(file, [
      fx("A", 12, "value", "values"),
      fx("B", 13, "Anchored", "Anchor"),
      fx("C", 9, "list", "lists"),
    ]);
    assert.equal(
      r.stdout.split("\n").filter((l) => l.includes("ERROR cuts protected"))
        .length,
      3,
    );
  });

  it("protects comments, autolinks, references, footnotes, admonitions, entities and tables", () => {
    const { file } = fixture(
      "p.md",
      lines(
        "Text <!-- hidden note --> and <https://auto.link/x> plus [ref][label] and [^1] and &amp; entity.",
        "",
        "[label]: https://example.com/ref",
        "",
        "> [!NOTE]",
        "> Callout text.",
        "",
        ":::tip",
        "",
        "| a | b |",
        "| --- | :---: |",
        "",
        "Bare https://bare.example/path url and ``double `tick` code`` here.",
        "",
        "~~~",
        "tilde fence",
        "~~~",
        "import x from 'y';",
        "export const meta = {};",
        "<Comp",
        '  title="Multi line"',
        "/>",
        "<notatag and <x-y>",
      ),
    );
    const words = [
      "hidden",
      "auto",
      "label",
      "1",
      "amp",
      "example",
      "NOTE",
      "tip",
      "---",
      "bare",
      "tick",
      "tilde",
      "y",
      "meta",
      "Comp",
    ];
    const lineOf = {
      hidden: 1,
      auto: 1,
      label: 1,
      1: 1,
      amp: 1,
      example: 3,
      NOTE: 5,
      tip: 8,
      "---": 11,
      bare: 13,
      tick: 13,
      tilde: 16,
      y: 18,
      meta: 19,
      Comp: 20,
    };
    const r = diff(
      file,
      words.map((w) =>
        w === "---" ? fx(w, 11, "| ---", "|---") : fx(w, lineOf[w], w, `${w}Q`),
      ),
    );
    for (const l of r.stdout.trimEnd().split("\n"))
      assert.match(l, /ERROR cuts protected text/, l);
    const ok = diff(file, [
      fx("T", 21, "Multi line", "Multi-line"),
      fx("U", 6, "Callout", "Call-out"),
      fx("V", 10, "a", "A"),
    ]);
    assert.equal(ok.code, 0, ok.stdout);
  });

  it("keeps .astro script tokenizer edge cases as code", () => {
    const src = lines(
      "---",
      "const a = { 'key': 'Some value text', [x]: 'Computed key text' };",
      "const b = obj['Not an item'] ? fn('arg text') : null;",
      "const c = x / 2 / 'Divided text here';",
      "const d = typeof /re/.test('Regex arg text');",
      "const e = `outer ${ { inner: `nested ${y}` } } tail` + 'After template text';",
      "const f = ['Item with \\'escape\\' text', 'Unterminated",
      "];",
      "let { g = 'Destructured default' } = props;",
      "const h = { src: 'Image source text', alt: 'Alt text here' };",
      "fn({ title: 'Call object title' });",
      "const i = a?.b ?? 'Fallback text here';",
      "const j = x ? y : z; const k = { l: 'After ternary text' };",
      "const m = 'App';",
      "const n = [1, 'Mixed array text'];",
      "const o = (a) => a; const p = [`tpl`, 'Array after template'];",
      "const q = [ 'Spaced array item' ];",
      "const r = cond ? { s: 'Nested value text' } : null;",
      "foo: 'Label value text'",
      "---",
      "<p>{`template ${x}`} {a ? 'Ternary text' : b ?? 'Nullish text'} {'Plain string text'} {fn('Call arg text')}</p>",
      "<p>{() => 'Arrow text here'} {x || 'Or text here'}</p>",
      "<Comp text={items} label={`tpl`} note={'Note text'} />",
    );
    const { file } = fixture("x.astro", src);
    const j = scanJson(file);
    assert.deepEqual(
      j.frontmatter_text.map((x) => x[2]),
      [
        "Some value text",
        "Computed key text",
        "Not an item",
        "Item with \\'escape\\' text",
        "Destructured default",
        "Alt text here",
        "Call object title",
        "After ternary text",
        "Mixed array text",
        "Array after template",
        "Spaced array item",
        "Nested value text",
      ],
    );
    assert.deepEqual(
      j.text_props.map((x) => x[3]),
      [
        "Note text",
        "Ternary text",
        "Nullish text",
        "Plain string text",
        "Arrow text here",
        "Or text here",
      ],
    );
  });

  it("handles copy-like heuristics for .astro attributes", () => {
    const attrs = [
      'a="Hello world"',
      'b="hello"',
      'c="Hello"',
      'd="/path/x"',
      'e="https://x.y"',
      'f="file.png"',
      'g="snake_case"',
      'h="camelCase"',
      'i="a.b"',
      'j="UPPER"',
      'k="foo-bar"',
      'l="Foo-bar"',
      'm="px-4 py-2 md:flex"',
      'n="px-4 py-2 Stop."',
      'o="123"',
      'p="a\\b"',
      'q="I"',
      'r="mt-2 Really nice words here"',
    ];
    const { file } = fixture(
      "h.astro",
      lines(`<div ${attrs.join(" ")}>x</div>`),
    );
    const got = scanJson(file).text_props.map((x) => x[2]);
    assert.deepEqual(got, ["a", "b", "c", "l", "n", "q", "r"]);
  });

  it("decodes a BOM, skips unknown kinds and keeps a malformed fence open", () => {
    const { file } = fixture(
      "b.md",
      `\ufeffHello world text.\n\n\`\`\`\nnever closed\n`,
    );
    const j = scanJson(file);
    assert.deepEqual(j.outline, [
      { lines: [1, 5], section: "(intro)", words: 3 },
    ]);
    const bad = fixture("bad.mdx", Buffer.from([0xff, 0xfe, 0x00]));
    const r = run(["scan", bad.file]);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /^error: /);
  });

  it("exits quietly when stdout closes early", () => {
    const { file } = fixture(
      "big.md",
      lines(...Array.from({ length: 3000 }, (_, i) => `Line ${i} text here.`)),
    );
    const r = spawnSync(
      "sh",
      [
        "-c",
        `"${process.execPath}" "${SCRIPT}" show "${file}" --lines 1-3000 | head -1`,
      ],
      { encoding: "utf8" },
    );
    assert.equal(r.stdout, "L1–3000 · § (intro)\n");
  });
});

describe("edge cases", () => {
  it("escapes quotes and non-printable characters in messages", () => {
    const { file } = fixture(
      "e.md",
      lines(`It's "both" \x01 \u200b \u{e0001} 😀 end`),
    );
    const r = diff(file, [
      fx("A", 1, "missing", "x"),
      { ...fx("B", 1, "end", "End"), code: 5 },
    ]);
    assert.equal(
      r.stdout,
      lines(
        `A  ERROR old not found starting on L1: 'It\\'s "both" \\x01 \\u200b \\U000e0001 😀 end'`,
        "B  ERROR unknown code 5 (∈ SP PU CAP SVA PAA FRAG RUN MOD HOM PREP ART TENSE WORD FMT TONE)",
      ),
    );
  });

  it("rounds token percentages half to even", () => {
    const pct = (before, afterLine) => {
      const { root, file } = fixture(
        "r.md",
        lines(
          before,
          ...Array.from(
            { length: 398 - before.split(" ").length + 2 },
            () => "x",
          ),
        ),
      );
      const orig = path.join(root, "o.md");
      fs.copyFileSync(file, orig);
      fs.writeFileSync(
        file,
        fs.readFileSync(file, "utf8").replace(before, afterLine),
      );
      return run(["check", file, "--orig", orig]).stdout.match(
        /changed tokens: (.*)/,
      )[1];
    };
    assert.equal(pct("a b", "a"), "1 of 400 (0.2%) on 1 lines");
    assert.equal(pct("a b c d", "a"), "3 of 400 (0.8%) on 1 lines");
  });

  it("names slugs for files without an extension", () => {
    for (const name of ["noext", "..md"]) {
      const { file } = fixture(name, lines("Some text here."));
      assert.equal(scanJson(file).slug, name);
    }
  });

  it("handles tags, spreads and attributes that end early in .astro", () => {
    const { file } = fixture(
      "t.astro",
      lines(
        "<p>{x // trailing note}</p>",
        "<a+b> text",
        '<div {...{ a: "x\\"}" }} title="After spread">y</div>',
        '<Comp {...a <!--{-->} title="Unreached title">z</Comp>',
        "<p a= >w</p>",
      ),
    );
    assert.deepEqual(scanJson(file).text_props, [
      [3, "div", "title", "After spread"],
    ]);
  });

  it("scans and shows files that end without a newline", () => {
    const { file } = fixture(
      "n.md",
      '---\ntitle: "42"\n---\n\n# Head\n\n- one\n- two',
    );
    const j = scanJson(file);
    assert.deepEqual(j.outline, [
      { lines: [5, 8], section: "# Head", words: 3 },
    ]);
    assert.deepEqual(j.conventions.find((r) => r.key === "list-end").post, {
      none: [7, 8],
    });
    assert.equal(j.in_scope_words, 3);
    assert.equal(
      run(["show", file, "--para", "8", "--context", "0"]).stdout,
      lines("L7–8 · § Head", "  7 │ - one", "  8 │ - two"),
    );
    const tight = fixture("h.md", "one\ntwo\n# Head\nlast");
    assert.equal(
      run(["show", tight.file, "--para", "1", "--context", "0"]).stdout,
      lines("L1–2 · § (intro)", "  1 │ one", "  2 │ two"),
    );
    assert.equal(
      run(["show", tight.file, "--para", "4", "--context", "0"]).stdout,
      lines("L4–4 · § Head", "  4 │ last"),
    );
    const items = fixture("i.md", lines("- _", "- *", "- `x`", ""));
    assert.deepEqual(
      scanJson(items.file).conventions.find((r) => r.key === "list-start").post,
      {},
    );
  });

  it("validates and checks files that end inside protected text", () => {
    const { root, file } = fixture("f.md", "Text a_b.\n_\n\n```\ncode");
    const orig = path.join(root, "o.md");
    fs.copyFileSync(file, orig);
    const r = diff(file, [
      fx("A", 2, "_", "-"),
      fx("B", 1, "a_b", "a__b"),
      fx("C", 5, "code", "c"),
      fx("D", 2, "_", "__"),
    ]);
    assert.equal(
      r.stdout,
      lines(
        'A  L2    SP    {+"-"+}',
        "B  L1    SP    Text ab.",
        "D  L2    SP    ",
        "C  ERROR cuts protected text '```\\ncode' — move the boundary of old",
      ),
    );
    assert.equal(
      run(["check", file, "--orig", orig]).stdout,
      lines(
        "lines: 5 → 5",
        "protected: identical (1 segments)",
        "updatedDate: unchanged",
        "changed tokens: 0 of 4 (0.0%) on 0 lines",
      ),
    );
  });
});

describe("log", () => {
  const row = (extra = {}) =>
    JSON.stringify({
      date: "2026-11-29",
      post: "a-note",
      item: "punctuation L3–L4",
      pick: "applied A",
      answer: "Apply A | yes",
      scores: { top: "A" },
      ...extra,
    });

  it("creates the log from its template, then appends and bumps updated", () => {
    const file = path.join(tmp(), "nested", "decisions.md");
    const first = run(["log", file], { input: row() });
    assert.equal(first.code, 0, first.stderr);
    assert.match(first.stdout, /^created /);
    const second = run(["log", file], {
      input: row({
        date: "2026-11-30",
        answer: "Keep\nit",
        pick: "kept",
        scores: null,
      }),
    });
    assert.equal(second.code, 0, second.stderr);
    assert.match(second.stdout, /^appended /);
    const text = fs.readFileSync(file, "utf8");
    assert.match(text, /^id: proofreader-decisions$/m);
    assert.match(text, /^skill: blog-proofreader$/m);
    assert.match(text, /^updated: 2026-11-30$/m);
    assert.ok(
      text.includes(
        '| 2026-11-29 | a-note | punctuation L3–L4 | applied A | "Apply A \\| yes" | {"top":"A"} |\n',
      ),
    );
    assert.ok(
      text.includes(
        '| 2026-11-30 | a-note | punctuation L3–L4 | kept | "Keep it" | none |\n',
      ),
    );
  });

  it("keeps string scores and adds a missing final newline", () => {
    const { file } = fixture(
      "d.md",
      "updated: 2026-01-01\n| Date | Post | Item | Pick | Answer | scores |\n| --- | --- | --- | --- | --- | --- |",
    );
    const r = run(["log", file], { input: row({ scores: "raw" }) });
    assert.equal(r.code, 0, r.stderr);
    const text = fs.readFileSync(file, "utf8");
    assert.match(text, /\| --- \|\n\| 2026-11-29 .* \| raw \|\n$/);
    assert.match(text, /^updated: 2026-11-29$/m);
  });

  it("rejects bad rows and foreign files with exit 1", () => {
    const dir = tmp();
    const file = path.join(dir, "d.md");
    for (const [input, rx] of [
      ["{", /row JSON on stdin/],
      ["[]", /expected one object/],
      ["null", /expected one object/],
      [row({ post: " " }), /missing post/],
      [row({ answer: 3 }), /missing answer/],
      [row({ date: "2026-02-30" }), /date must be YYYY-MM-DD/],
    ]) {
      const r = run(["log", file], { input });
      assert.equal(r.code, 1, input);
      assert.match(r.stderr, rx);
    }
    assert.equal(fs.existsSync(file), false);
    const { file: other } = fixture("other.md", "hello\n");
    const r = run(["log", other], { input: row() });
    assert.equal(r.code, 1);
    assert.match(r.stderr, /not a decisions log/);
  });

  it("needs a target path", () => {
    const r = run(["log"]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /log: missing <post>/);
  });
});
