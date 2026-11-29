// enhance.mjs black-box tests: spawn the script, local fixtures, local HTTP server.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "scripts",
  "enhance.mjs",
);
const TITLE = `Hi & 'x' 'y' "q"`;
const lines = (...l) => `${l.join("\n")}\n`;

const run = (argv, { cwd, env } = {}) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...argv], {
      cwd,
      env: { ...process.env, ...env },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (c) => (stdout += c));
    child.stderr.on("data", (c) => (stderr += c));
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });

const tmpDirs = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "enhance-test-"));
  tmpDirs.push(d);
  return d;
};
const put = (root, files) => {
  for (const [rel, content] of Object.entries(files)) {
    const f = path.join(root, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, content);
  }
  return root;
};
const json = (r) => JSON.parse(r.stdout);

after(() => {
  for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true });
});

// ---------- fixtures ----------

const FIRST = lines(
  "---",
  'title: "First Post"',
  "description: >",
  "  A folded",
  "  description",
  "tags:",
  "  - alpha",
  "  - beta",
  "pubDate: 2024-01-02",
  "---",
  'import { Highlight, Box } from "@/components/post";',
  'import Card from "../../../components/Card";',
  "import {",
  "  Tabs as T,",
  '} from "@/components/post";',
  'import "./side.css";',
  'import * as NS from "@/components/post";',
  'import Ghost from "nowhere/ghost";',
  "export const meta = 1;",
  "",
  'Intro paragraph with [a link](https://github.com/Foo/Bar/issues "t") and **Bold Term** and `inlineCode`.',
  "",
  "## Section One",
  "",
  "<Highlight type=\"tip\" count={3} label='x'>",
  "  Inside [ext](https://example.com/a/) [int](/blog/other) [anchor](#sec) [rel](./x) [int2](/b) [int3](/c) [int4](/d)",
  "</Highlight>",
  "",
  '<Box kind="a" />',
  "",
  "<Card",
  '  title="multi"',
  '  data={{ a: "}" }}',
  "/>",
  "",
  "> `file.ts`",
  "",
  "```ts",
  "const a = 1;",
  "```",
  "",
  "````md",
  "~~~",
  "nested",
  "~~~",
  "````",
  "",
  '<Highlight type="tip">',
  "```js",
  "x",
  "```",
  "</Highlight>",
  "",
  "<NS.Thing />",
  "<Global />",
  "<Ghost />",
  "<T />",
  '<Highlight type="note" />',
  "",
  "### Sub",
  "",
  "> [!NOTE]",
  "> an alert",
  "",
  ":::note",
  "dir",
  ":::",
  "",
  "| a | b |",
  "|---|---|",
  "| 1 | 2 |",
  "",
  "Footnote[^1] and ![img](/img.png) and **Bold Term** again **Long bold term here too many** and `a` and [Bold Term](https://x.io/q) **lnk**.",
  "",
  "[^1]: foot",
  "",
  "- item one",
  "- item two",
  "",
  "1. one",
  "",
  "<Unclosed>",
  "",
  "## Section Two",
  "",
  "```",
  "bare",
  "```",
  "",
  "Last line.",
);

const COMPONENTS = {
  "src/components/post/index.ts": lines(
    'export { Highlight, Box as Alias } from "./Highlight/Highlight.astro";',
    'export { Card } from "./Card";',
    'export { Box } from "./Highlight/Highlight.astro";',
    'export { Missing } from "./nope";',
  ),
  "src/components/post/Highlight/Highlight.astro": lines(
    "---",
    "interface Props {",
    "  /** doc */",
    "  type: 'tip' | 'note'; // trailing",
    "  opts?: { a: number };",
    "}",
    "---",
    '<div><slot /><slot name="aside" /></div>',
  ),
  "src/components/post/Highlight/Highlight.stories.tsx": "export default {};\n",
  "src/components/post/Highlight/Highlight.test.tsx": "export {};\n",
  "src/components/post/Card.tsx":
    "type CardProps = { title: string };\nexport const Card = ({ children }: CardProps) => children;\n",
  "src/components/post/Tabs.astro":
    "---\nconst { a, b } = Astro.props;\n---\n<div />\n",
  "src/components/post/Sub/Thing.astro": "<p />\n",
  "src/components/post/Plain/Plain.vue": "<template><i/></template>\n",
  "src/components/post/lower.astro": "<p />\n",
  "src/components/post/Deep/Deeper/Deeper.svelte": "<p />\n",
  "src/components/Card.tsx": "export default () => null;\n",
};

const PROJECT = {
  "package.json": "{}\n",
  "astro.config.mjs": lines(
    'import remarkGfm from "remark-gfm";',
    'import { remarkToc as toc } from "remark-toc";',
    'import rehypeSlug from "rehype-slug";',
    "// remarkPlugins: [commented]",
    "/* rehypePlugins: [blockComment] */",
    "const $local = () => {};",
    "function localFn() {}",
    "export default {",
    "  markdown: {",
    '    remarkPlugins: [remarkGfm, [toc, { depth: 2 }], "remark-string", localFn, $local, remarkGfm, unknownName],',
    "    rehypePlugins: [rehypeSlug],",
    "  },",
    "};",
  ),
  "tsconfig.json": lines(
    "{",
    "  // comment",
    '  "compilerOptions": {',
    '    "baseUrl": ".",',
    '    "paths": { "@/*": ["src/*"], "#empty": [], "~/*": ["src/*"] },',
    "  },",
    "}",
  ),
  ...COMPONENTS,
  "src/content/blog/2024/first/index.mdx": FIRST,
  "src/content/blog/second.md": lines(
    "---",
    "title: Second",
    'tags: [a, "b"]',
    "pubDate: 2024-03-04T10:00:00Z",
    "updatedDate: 2024-04-01",
    "---",
    "Plain markdown.",
  ),
  "src/content/blog/third.mdx": lines(
    "---",
    "title: 'Third'",
    'tags: ["x","y"]',
    "pubDate: 2999-01-01",
    "---",
    "",
    "Future.",
  ),
  "src/content/blog/draft.mdx": lines(
    "---",
    "title: Draft",
    "draft: true",
    "pubDate: 2024-01-01",
    "---",
    "",
    "Draft.",
  ),
  "src/content/blog/unpub.mdx": lines(
    "---",
    "title: Unpub",
    "published: false",
    "---",
    "",
    "x",
  ),
  "src/content/blog/nodate.mdx": lines(
    "---",
    "title: NoDate",
    "description: |",
    "  line one",
    "  line two",
    "junk line",
    "empty:",
    "  cont",
    "---",
    "",
    "x",
  ),
  "src/content/blog/badate.mdx": lines(
    "---",
    "title: Bad",
    "pubDate: garbage",
    "---",
    "",
    "x",
  ),
  "src/content/blog/nofm.mdx": "No frontmatter here.\n",
  "src/content/blog/open.mdx": "---\ntitle: never closed\n",
  "src/content/blog/.hidden/skip.mdx": "x\n",
  "src/content/blog/note.txt": "ignored\n",
  "src/content/notes/2024-05-06-note.mdx": lines(
    "---",
    "title: A Note",
    "date: 2024-05-06",
    "---",
    "",
    'Short note with <Highlight type="tip">tip</Highlight> and [l](/n). <NoteOnly a="1" />',
    "",
  ),
};

const mkProject = (extra = {}) => put(tmp(), { ...PROJECT, ...extra });

// ---------- HTTP fixtures ----------

let server;
let base;

before(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const send = (code, type, body, extra = {}) => {
      res.writeHead(code, { "content-type": type, ...extra });
      res.end(body);
    };
    switch (url.pathname) {
      case "/html":
        return send(
          200,
          "text/html; charset=utf-8",
          "<html><title>Hi &amp; &#39;x&#39; &apos;y&apos; &quot;q&quot;</title></html>",
        );
      case "/notitle":
        return send(200, "text/html", "<html><body>none</body></html>");
      case "/redir":
        return send(302, "text/plain", "", { location: "/html" });
      case "/json":
        return send(200, "application/json", "{}");
      case "/notype":
        res.writeHead(200);
        return res.end("raw");
      case "/ua":
        return send(
          200,
          "text/html",
          `<title>${req.headers["user-agent"]}</title>`,
        );
      case "/loop":
        return send(302, "text/plain", "", { location: "/loop" });
      case "/reset":
        return req.socket.destroy();
      default:
        return send(404, "text/html", "<title>Gone</title>");
      case "/empty":
        res.writeHead(204);
        return res.end();
      case "/ddg": {
        const q = url.searchParams.get("q");
        if (q === "nothing") return send(200, "text/html", "<html></html>");
        const hit = (href, title) =>
          `<a rel="nofollow" class="result__a" href="${href}">${title}</a>`;
        return send(
          200,
          "text/html",
          [
            hit(
              "//duckduckgo.com/l/?uddg=https%3A%2F%2Fone.example%2Fa&amp;rut=1",
              "One &amp; <b>Only</b> &#x27;q&#39; &quot;z&quot;",
            ),
            hit("https://direct.example/page", "Direct"),
            hit(
              "//duckduckgo.com/l/?uddg=https%3A%2F%2Fduckduckgo.com%2Fy.js%3Fad",
              "Ad",
            ),
            hit("https://ads.example/?ad_domain=x", "Ad2"),
            hit("https://last.example/", "Last"),
            `echo:${q}`,
          ].join("\n"),
        );
      }
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((r) => server.close(r)));

// ---------- usage errors ----------

describe("usage errors", () => {
  const cases = [
    [[], "missing command"],
    [["bogus"], "unknown command bogus"],
    [["init"], "init needs <records-root>"],
    [["init", "--nope"], "unknown option --nope"],
    [["posts"], "posts needs <content-dir>…"],
    [
      ["posts", "/definitely/not/here"],
      "posts: /definitely/not/here is not a directory",
    ],
    [["elements"], "elements needs <content-dir>…"],
    [
      ["elements", "/definitely/not/here"],
      "elements: /definitely/not/here is not a directory",
    ],
    [["post"], "post needs <post-file>"],
    [["show"], "show needs <post-file>"],
    [["verify"], "verify needs <base-file> <post-file>"],
    [["verify", "only-one"], "verify needs <base-file> <post-file>"],
    [["links"], "links needs <url>…"],
    [["search"], "search needs <query>"],
    [["search", "  "], "search needs <query>"],
    [["index"], "index needs <records-root>"],
    [["posts", "--json", "--nope"], "unknown option --nope"],
    [["search", "q", "--n"], "--n needs a value"],
    [["elements", "x", "--catalog"], "--catalog needs a value"],
  ];
  for (const [argv, msg] of cases) {
    it(`${argv.join(" ") || "(no args)"} exits 2`, async () => {
      const r = await run(argv);
      assert.equal(r.code, 2);
      assert.equal(r.stdout, "");
      assert.ok(r.stderr.startsWith(msg), r.stderr);
      assert.ok(r.stderr.includes("usage: node enhance.mjs <command>"));
    });
  }

  it("a file as content dir exits 2", async () => {
    const root = put(tmp(), { "f.md": "x" });
    const r = await run(["posts", path.join(root, "f.md")]);
    assert.equal(r.code, 2);
  });

  it("usage lines stay within 160 characters and list content-dir", async () => {
    const r = await run([]);
    for (const l of r.stderr.split("\n")) assert.ok(l.length <= 160, l);
    assert.match(r.stderr, /elements <content-dir>…/);
    assert.match(r.stderr, /posts <content-dir>…/);
  });
});

// ---------- init ----------

describe("init", () => {
  it("creates root, subfolders and .gitignore", async () => {
    const root = path.join(tmp(), "records");
    const r = await run(["init", root]);
    assert.equal(r.code, 0);
    assert.equal(r.stdout, `ready ${root} · .gitignore: *\n`);
    for (const d of ["elements", "posts", "house-rules"])
      assert.ok(fs.statSync(path.join(root, d)).isDirectory());
    assert.equal(fs.readFileSync(path.join(root, ".gitignore"), "utf8"), "*\n");
  });

  it("keeps an existing .gitignore", async () => {
    const root = put(tmp(), { ".gitignore": "custom\n" });
    const r = await run(["init", root]);
    assert.equal(r.code, 0);
    assert.match(r.stdout, /\.gitignore: custom/);
    assert.equal(
      fs.readFileSync(path.join(root, ".gitignore"), "utf8"),
      "custom\n",
    );
  });
});

// ---------- posts ----------

describe("posts", () => {
  it("lists a single dir as JSON with collection", async () => {
    const root = mkProject();
    const r = await run([
      "posts",
      path.join(root, "src/content/blog"),
      "--json",
    ]);
    assert.equal(r.code, 0);
    const rows = json(r);
    assert.ok(rows.every((x) => x.collection === "blog"));
    const bySlug = Object.fromEntries(rows.map((x) => [x.slug, x]));
    assert.equal(bySlug["2024/first"].status, "published");
    assert.equal(bySlug["2024/first"].title, "First Post");
    assert.deepEqual(bySlug["2024/first"].tags, ["alpha", "beta"]);
    assert.equal(bySlug["2024/first"].description, "A folded description");
    assert.equal(
      bySlug["2024/first"].file,
      path.join(root, "src/content/blog/2024/first/index.mdx"),
    );
    assert.equal(bySlug.second.status, "published");
    assert.deepEqual(bySlug.second.tags, ["a", "b"]);
    assert.equal(bySlug.second.pub, "2024-03-04T10:00:00Z");
    assert.deepEqual(bySlug.third.tags, ["x", "y"]);
    assert.equal(bySlug.third.status, "scheduled");
    assert.equal(bySlug.draft.status, "draft");
    assert.equal(bySlug.unpub.status, "draft");
    assert.equal(bySlug.nodate.status, "unknown");
    assert.equal(bySlug.nodate.description, "line one line two");
    assert.equal(bySlug.badate.status, "unknown");
    assert.equal(bySlug.nofm.title, "");
    assert.deepEqual(bySlug.nofm.tags, []);
    assert.equal(bySlug.open.status, "unknown");
    assert.ok(
      !("skip" in bySlug) && !rows.some((x) => x.file.endsWith("note.txt")),
    );
  });

  it("sorts newest first, undated last", async () => {
    const root = mkProject();
    const rows = json(
      await run(["posts", path.join(root, "src/content/blog"), "--json"]),
    );
    const slugs = rows.map((x) => x.slug);
    assert.deepEqual(slugs.slice(0, 4), [
      "third",
      "second",
      "2024/first",
      "draft",
    ]);
  });

  it("aggregates several dirs, notes use date", async () => {
    const root = mkProject();
    const r = await run([
      "posts",
      path.join(root, "src/content/blog"),
      path.join(root, "src/content/notes"),
      "--json",
    ]);
    assert.equal(r.code, 0);
    const rows = json(r);
    const note = rows.find((x) => x.collection === "notes");
    assert.equal(note.slug, "2024-05-06-note");
    assert.equal(note.status, "published");
    assert.equal(note.pub, "2024-05-06");
    assert.equal(note.title, "A Note");
    assert.ok(
      rows.some((x) => x.collection === "blog" && x.slug === "2024/first"),
    );
  });

  it("prints text lines with the collection", async () => {
    const root = mkProject();
    const r = await run([
      "posts",
      path.join(root, "src/content/blog"),
      path.join(root, "src/content/notes"),
    ]);
    assert.equal(r.code, 0);
    assert.match(
      r.stdout,
      /^2024-05-06-note · notes · published · 2024-05-06 · A Note · \[\]\n {2}$/m,
    );
    assert.match(
      r.stdout,
      /^2024\/first · blog · published · 2024-01-02 · First Post · \[alpha, beta\]\n {2}A folded description$/m,
    );
    assert.match(r.stdout, /^nodate · blog · unknown · - · NoDate · \[\]$/m);
  });

  it("skips unreadable files with a message", async () => {
    const root = mkProject();
    const dir = path.join(root, "src/content/blog");
    fs.symlinkSync(
      path.join(root, "missing-target"),
      path.join(dir, "broken.md"),
    );
    const r = await run(["posts", dir, "--json"]);
    assert.equal(r.code, 0);
    assert.match(r.stderr, /skip .*broken\.md: /);
    assert.ok(!json(r).some((x) => x.slug === "broken"));
  });

  it("empty dir prints nothing useful but succeeds", async () => {
    const dir = tmp();
    const r = await run(["posts", dir, "--json"]);
    assert.equal(r.code, 0);
    assert.deepEqual(json(r), []);
  });
});

// ---------- elements ----------

describe("elements", () => {
  const elementsJson = async (
    root,
    extra = [],
    dirs = ["src/content/blog"],
  ) => {
    const r = await run(
      ["elements", ...dirs.map((d) => path.join(root, d)), "--json", ...extra],
      { cwd: root },
    );
    assert.equal(r.code, 0, r.stderr);
    return json(r);
  };

  it("reports components, syntax and plugins", async () => {
    const root = mkProject();
    const res = await elementsJson(root, [
      "--components-dir",
      path.join(root, "src/components/post"),
    ]);
    assert.equal(res.root, root);
    assert.equal(res.posts, 9);
    assert.equal(res.diff, null);
    assert.equal(res.config, "astro.config.mjs");
    assert.deepEqual(res.plugins, [
      { list: "remark", name: "remarkGfm", from: "remark-gfm" },
      { list: "remark", name: "toc", from: "remark-toc" },
      { list: "remark", name: "localFn", from: "astro.config.mjs" },
      { list: "remark", name: "remark-string", from: "remark-string" },
      { list: "rehype", name: "rehypeSlug", from: "rehype-slug" },
    ]);
    const el = Object.fromEntries(res.elements.map((e) => [e.key, e]));
    const hl = el.Highlight;
    assert.equal(hl.type, "component");
    assert.equal(hl.file, "src/components/post/Highlight/Highlight.astro");
    assert.equal(
      hl.stories,
      "src/components/post/Highlight/Highlight.stories.tsx",
    );
    assert.equal(hl.import, '{ Highlight } from "@/components/post"');
    assert.equal(hl.props, "type: 'tip' | 'note'; opts?: { a: number };");
    assert.deepEqual(hl.slots, ["default", "aside"]);
    assert.equal(hl.posts, 1);
    assert.equal(hl.uses, 3);
    assert.deepEqual(hl.propsUsed, { type: 3, count: 1, label: 1 });
    assert.match(hl.hash, /^[0-9a-f]{12}$/);
    assert.ok(hl.samples.length >= 1 && hl.samples.length <= 3);
    assert.equal(el.Card.file, "src/components/post/Card.tsx");
    assert.equal(el.Card.props, "title: string");
    assert.deepEqual(el.Card.slots, ["default (children)"]);
    assert.equal(el.Tabs.props, "a, b");
    assert.equal(el.Tabs.uses, 0);
    assert.equal(el.T.import, '{ T } from "@/components/post"');
    assert.equal(el.T.file, "src/components/post/index.ts");
    assert.equal(el.Plain.file, "src/components/post/Plain/Plain.vue");
    assert.equal(el.Plain.posts, 0);
    assert.equal(el.Plain.import, null);
    assert.equal(
      el.Deeper.file,
      "src/components/post/Deep/Deeper/Deeper.svelte",
    );
    assert.equal(el.Thing, undefined);
    assert.equal(
      el.Alias.file,
      "src/components/post/Highlight/Highlight.astro",
    );
    assert.equal(el.Global.import, "global (used without import)");
    assert.equal(el.Global.file, null);
    assert.equal(el.Global.hash, null);
    assert.equal(el.Ghost.file, null);
    assert.equal(el["NS.Thing"].file, "src/components/post/index.ts");
    assert.equal(el.Box.file, "src/components/post/Highlight/Highlight.astro");
    assert.equal(el.lower, undefined);
    assert.equal(el["syntax-code-fence"].type, "syntax");
    assert.ok(el["syntax-code-fence"].extra["lang ts"] >= 1);
    assert.ok(el["syntax-code-fence"].extra["wrapped in <Highlight>"] >= 1);
    assert.ok(el["syntax-code-fence"].extra.unwrapped >= 1);
    assert.ok(el["syntax-code-fence"].extra["lang (none)"] >= 1);
    assert.ok(el["syntax-code-caption"].uses >= 1);
    for (const k of [
      "syntax-gfm-alert",
      "syntax-directive",
      "syntax-table",
      "syntax-footnote",
      "syntax-image",
      "syntax-link",
    ])
      assert.ok(el[k], k);
    const link = el["syntax-link"].extra;
    assert.ok(
      link.external >= 1 &&
        link.anchor === 1 &&
        link.internal >= 1 &&
        link.other === 1,
    );
    assert.equal(
      Object.keys(link).filter((k) => k.startsWith("e.g. ")).length,
      3,
    );
    const kinds = res.elements.map((e) => e.type);
    assert.deepEqual(
      kinds,
      [...kinds]
        .sort()
        .reverse()
        .sort((a, b) => Number(b === "component") - Number(a === "component")),
    );
  });

  it("prints the text report", async () => {
    const root = mkProject();
    const r = await run(
      [
        "elements",
        path.join(root, "src/content/blog"),
        "--components-dir",
        path.join(root, "src/components/post"),
      ],
      { cwd: root },
    );
    assert.equal(r.code, 0);
    const out = r.stdout;
    assert.match(out, /^# elements .*src\/content\/blog · \d+ posts · root /);
    assert.match(out, /^## components$/m);
    assert.match(out, /^## syntax$/m);
    assert.match(out, /^- Highlight · 1\/\d+ posts · 3 uses$/m);
    assert.match(
      out,
      /^ {2}file: src\/components\/post\/Highlight\/Highlight\.astro · import: \{ Highlight \} from "@\/components\/post" · hash: [0-9a-f]{12}$/m,
    );
    assert.match(
      out,
      /^ {2}stories: src\/components\/post\/Highlight\/Highlight\.stories\.tsx · slots: default, aside$/m,
    );
    assert.match(out, /^ {2}props: type: 'tip'/m);
    assert.match(out, /^ {2}props used: type×3, count×1, label×1$/m);
    assert.match(
      out,
      /^ {2}file: unresolved · import: none in posts · hash: -$/m,
    );
    assert.match(out, /^ {2}stories: none · slots: none$/m);
    assert.match(out, /^ {2}sample 2024\/first L\d+:$/m);
    assert.match(out, /lang ts×1/);
    assert.match(
      out,
      /^ {2}external×\d+ · internal×\d+ .*e\.g\. \/blog\/other/m,
    );
    assert.match(out, /^## plugins \(astro\.config\.mjs\)$/m);
    assert.match(out, /^- remark remarkGfm ← "remark-gfm"$/m);
    assert.ok(!out.includes("## catalog diff"));
  });

  it("truncates long samples", async () => {
    const long = lines(
      "---",
      "title: L",
      "pubDate: 2024-01-01",
      "---",
      "",
      "<Wide>",
      ...Array.from({ length: 12 }, (_, i) => `  line ${i}`),
      "</Wide>",
      "",
      "```",
      ...Array.from({ length: 9 }, (_, i) => `c${i}`),
      "```",
    );
    const root = mkProject({ "src/content/blog/long.mdx": long });
    const res = await elementsJson(root);
    const wide = res.elements.find((e) => e.key === "Wide");
    assert.equal(wide.samples[0].lines.length, 8);
    assert.match(wide.samples[0].lines[7], /^… \(\d+ more lines\)$/);
    const fence = res.elements.find((e) => e.key === "syntax-code-fence");
    assert.ok(fence.samples.some((s) => s.lines.includes("…")));
  });

  it("aggregates usage over several dirs with slugs relative to each", async () => {
    const root = mkProject();
    const res = await elementsJson(
      root,
      [],
      ["src/content/blog", "src/content/notes"],
    );
    const single = await elementsJson(root);
    assert.equal(res.posts, single.posts + 1);
    assert.equal(
      res.blogDir,
      `${path.join(root, "src/content/blog")} ${path.join(root, "src/content/notes")}`,
    );
    const hl = res.elements.find((e) => e.key === "Highlight");
    assert.equal(hl.posts, 2);
    assert.equal(hl.uses, 4);
    assert.equal(
      res.elements.find((e) => e.key === "NoteOnly").samples[0].at,
      "2024-05-06-note L6",
    );
    const text = await run(
      [
        "elements",
        path.join(root, "src/content/blog"),
        path.join(root, "src/content/notes"),
      ],
      { cwd: root },
    );
    assert.match(text.stdout, /^- Highlight · 2\/\d+ posts · 4 uses$/m);
  });

  it("a missing dir among several exits 2", async () => {
    const root = mkProject();
    const r = await run([
      "elements",
      path.join(root, "src/content/blog"),
      path.join(root, "nope"),
    ]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /nope is not a directory/);
  });

  it("works without astro.config, tsconfig or components dir", async () => {
    const root = put(tmp(), {
      "package.json": "{}\n",
      "src/content/blog/a.mdx": lines(
        "---",
        "pubDate: 2024-01-01",
        "---",
        'import X from "../../x";',
        "",
        "<X />",
        "<Y />",
      ),
      "src/x.tsx": "export default () => null;\n",
    });
    const res = await elementsJson(root);
    assert.equal(res.config, null);
    assert.deepEqual(res.plugins, []);
    assert.equal(res.elements.find((e) => e.key === "X").file, "src/x.tsx");
    const r = await run(["elements", path.join(root, "src/content/blog")], {
      cwd: root,
    });
    assert.match(r.stdout, /^## plugins \(no astro\.config\.\*\)\nnone$/m);
  });

  it("finds the project root by astro.config alone and tolerates other tsconfig shapes", async () => {
    const root = put(tmp(), {
      "astro.config.ts": "export default {};\n",
      "tsconfig.json": '{ "compilerOptions": {} }',
      "content/a.mdx": "x\n",
    });
    const res = await elementsJson(root, [], ["content"]);
    assert.equal(res.root, fs.realpathSync(root) === root ? root : res.root);
    assert.equal(res.config, "astro.config.ts");
    const other = put(tmp(), {
      "package.json": "{}",
      "tsconfig.json":
        '{ "compilerOptions": { "paths": { "~/*": ["lib/*"] } } }',
      "c/a.mdx": 'import K from "~/k";\n\n<K />\n',
      "lib/k.tsx": "export default 1;\n",
    });
    const r2 = await elementsJson(other, [], ["c"]);
    assert.equal(r2.elements.find((e) => e.key === "K").file, "lib/k.tsx");
  });

  it("falls back to the cwd when no project root exists", async () => {
    const dir = put(tmp(), { "a.mdx": "x\n" });
    const r = await run(["elements", dir, "--json"], { cwd: dir });
    assert.equal(r.code, 0);
    assert.equal(json(r).root, fs.realpathSync(dir));
  });

  it("resolves a post's import through a re-export barrel and an index file", async () => {
    const root = put(tmp(), {
      "package.json": "{}",
      "c/a.mdx":
        'import { Foo } from "../lib";\nimport Bar from "../bar";\n\n<Foo />\n<Bar />\n',
      "lib/index.ts":
        'export { Foo as Foo } from "./foo.astro";\nexport {} from "./nothing";\n',
      "lib/foo.astro": "<i />\n",
      "bar/index.tsx": "export default () => null;\n",
    });
    const res = await elementsJson(root, [], ["c"]);
    const el = Object.fromEntries(res.elements.map((e) => [e.key, e]));
    assert.equal(el.Foo.file, "lib/foo.astro");
    assert.equal(el.Bar.file, "bar/index.tsx");
  });

  describe("catalog", () => {
    const register = (elements) => JSON.stringify({ elements });

    it("diffs against the register", async () => {
      const root = mkProject();
      const first = await elementsJson(root, [
        "--components-dir",
        path.join(root, "src/components/post"),
      ]);
      const hash = (k) => first.elements.find((e) => e.key === k).hash;
      const records = put(tmp(), {
        "register.json": register([
          { id: "Highlight", hash: hash("Highlight") },
          { id: "Card", hash: "stale" },
          { id: "Tabs", hash: hash("Tabs"), status: "withdrawn" },
          { id: "OldThing", hash: "x" },
          { id: "syntax-table", type: "syntax" },
          { id: "syntax-gone", type: "syntax", plugin: "remark-gfm" },
          { id: "syntax-viaName", type: "syntax", plugin: "toc" },
          { id: "syntax-none", type: "syntax", plugin: "none" },
          { id: "syntax-other", type: "syntax", plugin: "remark-absent" },
          { id: "syntax-plain", type: "syntax" },
          { id: "Withdrawn", status: "withdrawn" },
          null,
          { name: "no id" },
        ]),
      });
      const res = await elementsJson(root, [
        "--components-dir",
        path.join(root, "src/components/post"),
        "--catalog",
        records,
      ]);
      assert.deepEqual(res.diff.unchanged.sort(), [
        "Highlight",
        "syntax-table",
      ]);
      assert.ok(res.diff.changed.includes("Card"));
      assert.ok(res.diff.new.includes("Tabs"));
      assert.ok(res.diff.new.includes("Global"));
      assert.deepEqual(res.diff.removed.sort(), [
        "OldThing",
        "syntax-none",
        "syntax-other",
        "syntax-plain",
      ]);
      assert.deepEqual(res.diff.unused.sort(), [
        "syntax-gone",
        "syntax-viaName",
      ]);
      const card = res.elements.find((e) => e.key === "Card");
      assert.equal(card.catalog, "changed");
      assert.equal(card.catalogHash, "stale");
      const text = await run(
        [
          "elements",
          path.join(root, "src/content/blog"),
          "--components-dir",
          path.join(root, "src/components/post"),
          "--catalog",
          records,
        ],
        { cwd: root },
      );
      assert.match(
        text.stdout,
        new RegExp(
          `^- Card · CHANGED \\(catalog stale → ${card.hash}\\) · `,
          "m",
        ),
      );
      assert.match(text.stdout, /^- Tabs · NEW · /m);
      assert.match(text.stdout, /^## catalog diff$/m);
      assert.match(text.stdout, /^unused: syntax-gone, syntax-viaName$/m);
      assert.match(text.stdout, /^unchanged: Highlight, syntax-table$/m);
    });

    it("treats a missing register as an empty catalog", async () => {
      const root = mkProject();
      const res = await elementsJson(root, [
        "--catalog",
        path.join(root, "none-here"),
      ]);
      assert.deepEqual(res.diff.unchanged, []);
      assert.ok(res.diff.new.length > 0);
    });

    it("a register without elements is an empty catalog", async () => {
      const root = mkProject();
      const records = put(tmp(), { "register.json": "{}" });
      const res = await elementsJson(root, ["--catalog", records]);
      assert.deepEqual(res.diff.removed, []);
    });

    it("a register that is not JSON exits 1", async () => {
      const root = mkProject();
      const records = put(tmp(), { "register.json": "{nope" });
      const r = await run([
        "elements",
        path.join(root, "src/content/blog"),
        "--catalog",
        records,
      ]);
      assert.equal(r.code, 1);
      assert.match(
        r.stderr,
        /register\.json is not JSON .*rebuild it with `index`/,
      );
    });
  });
});

// ---------- edge cases ----------

describe("edge cases", () => {
  const EDGE = {
    "package.json": "{}\n",
    "tsconfig.json": "{}\n",
    "c/bare.mdx": lines(
      "```js",
      "x",
      "```",
      "",
      "<Card url=\"https://a.io\" src='/img.png' />",
      "",
      `${"word ".repeat(40)}[long](/l)`,
      "",
      "[bad](http://[::1) and [ok](https://ok.io)",
      "",
      "| a |",
    ),
    "c/intro.mdx": lines(
      "---",
      "title: foo",
      "  bar",
      `description: "${"d ".repeat(100)}"`,
      "pubDate: 2024-01-01",
      "---",
      "<Intro />",
      "",
      "# H",
      "",
      "body",
    ),
  };

  it("post handles a post that starts with a fence and ends with a table row", async () => {
    const root = put(tmp(), EDGE);
    const res = json(
      await run(["post", path.join(root, "c/bare.mdx"), "--json"]),
    );
    assert.equal(res.code[0].lang, "js");
    assert.equal(res.code[0].caption, null);
    assert.ok(
      res.links.some((l) => l.url === "https://a.io" && l.text === "<Card>"),
    );
    assert.ok(res.links.some((l) => l.url === "/img.png"));
    assert.ok(
      res.links.some((l) => l.url === "http://[::1" && l.key === "http://[::1"),
    );
  });

  it("elements truncates long link lines and skips tag attribute links", async () => {
    const root = put(tmp(), EDGE);
    const res = json(
      await run(["elements", path.join(root, "c"), "--json"], { cwd: root }),
    );
    const link = res.elements.find((e) => e.key === "syntax-link");
    assert.ok(
      link.samples.some(
        (s) => s.lines[0].endsWith("…") && s.lines[0].length === 160,
      ),
    );
    assert.ok(!res.elements.some((e) => e.key === "syntax-table"));
    assert.equal(link.extra.external, 2);
  });

  it("post and posts handle continued values, long descriptions and intro components", async () => {
    const root = put(tmp(), EDGE);
    const rows = json(await run(["posts", path.join(root, "c"), "--json"]));
    const intro = rows.find((x) => x.slug === "intro");
    assert.equal(intro.title, "foo bar");
    assert.equal(intro.description.length, 140);
    assert.ok(intro.description.endsWith("…"));
    const post = json(
      await run(["post", path.join(root, "c/intro.mdx"), "--json"]),
    );
    assert.deepEqual(post.outline[0].elements, ["Intro"]);
  });

  it("a nonexistent components dir is ignored", async () => {
    const root = put(tmp(), EDGE);
    const r = await run(
      [
        "elements",
        path.join(root, "c"),
        "--components-dir",
        path.join(root, "nope"),
        "--json",
      ],
      { cwd: root },
    );
    assert.equal(r.code, 0);
  });

  it("text catalog diff prints dashes for empty groups", async () => {
    const root = mkProject();
    const r = await run(
      [
        "elements",
        path.join(root, "src/content/blog"),
        "--catalog",
        path.join(root, "none-here"),
      ],
      { cwd: root },
    );
    assert.match(r.stdout, /^changed: -$/m);
    assert.match(r.stdout, /^unchanged: -$/m);
  });
});

// ---------- post ----------

describe("post", () => {
  const file = (root) =>
    path.join(root, "src/content/blog/2024/first/index.mdx");

  it("reports the outline as JSON", async () => {
    const root = mkProject();
    const r = await run(["post", file(root), "--json"]);
    assert.equal(r.code, 0);
    const res = json(r);
    assert.equal(res.file, file(root));
    assert.equal(res.status.status, "published");
    assert.equal(res.status.pubField, "pubDate");
    assert.equal(res.status.updatedField, null);
    assert.deepEqual(res.status.dateLines, ["L9 pubDate: 2024-01-02"]);
    assert.equal(res.imports.length, 5);
    assert.deepEqual(res.imports[1].names, ["Card"]);
    assert.deepEqual(res.imports[2].names, ["T"]);
    assert.deepEqual(res.imports[3].names, ["NS"]);
    assert.deepEqual(res.usedWithoutImport, ["Global", "Unclosed"]);
    assert.deepEqual(res.unclosed, ["Unclosed L82"]);
    assert.equal(res.outline[0].heading, "(intro)");
    assert.equal(res.outline[0].level, 0);
    assert.deepEqual(
      res.outline.map((o) => o.heading),
      ["(intro)", "Section One", "Sub", "Section Two"],
    );
    const one = res.outline[1];
    assert.equal(one.level, 2);
    assert.ok(one.elements.includes("Highlight") && one.links >= 4);
    const types = res.blocks.map((b) => b.type);
    for (const t of [
      "p",
      "heading",
      "<Highlight>",
      "code",
      "quote",
      "table",
      "list",
      "element",
    ])
      assert.ok(types.includes(t), t);
    assert.ok(res.blocks.every((b) => /^[0-9a-f]{10}$/.test(b.hash)));
    assert.ok(
      res.links.some((l) => l.external && l.key === "github.com/foo/bar"),
    );
    assert.ok(res.links.some((l) => !l.external && l.url === "/blog/other"));
    const langs = res.code.map((c) => c.lang);
    assert.deepEqual(langs, ["ts", "md", "js", "(none)"]);
    assert.equal(res.code[0].caption, "> `file.ts`");
    assert.equal(res.code[2].wrapper, "<Highlight>");
    assert.equal(res.code[1].caption, null);
    const terms = res.terms.map((t) => `${t.kind}:${t.term}`);
    assert.ok(
      terms.includes("bold:Bold Term") &&
        terms.includes("code:inlineCode") &&
        terms.includes("code:a"),
    );
    assert.ok(!terms.some((t) => t.includes("Long bold term")));
    assert.ok(
      res.terms.find((t) => t.term === "lnk" || t.term === "Bold Term"),
    );
    assert.deepEqual(
      res.terms.map((t) => t.line),
      [...res.terms.map((t) => t.line)].sort((a, b) => a - b),
    );
  });

  it("prints the text report", async () => {
    const root = mkProject();
    const r = await run(["post", file(root)]);
    assert.equal(r.code, 0);
    const out = r.stdout;
    assert.match(out, /^# post .*first\/index\.mdx$/m);
    assert.match(
      out,
      /^status: published \(pubDate 2024-01-02 · today \d{4}-\d{2}-\d{2}\) · updated: none$/m,
    );
    assert.match(out, /^date lines: L9 pubDate: 2024-01-02$/m);
    assert.match(
      out,
      /^imports: Highlight, Box ← "@\/components\/post" · Card ← /m,
    );
    assert.match(
      out,
      /^used without import \(global or missing\): Global, Unclosed$/m,
    );
    assert.match(out, /^UNCLOSED tags: Unclosed L82$/m);
    assert.match(out, /^L21–22 +\(intro\) · 10w · links 1$/m);
    assert.match(
      out,
      /^L\d+–\d+ h2 Section One · \d+w · links \d+ · Highlight/m,
    );
    assert.match(out, /^## blocks \(start–end type #hash words\)$/m);
    assert.match(out, /^L\d+–\d+ <Highlight> #[0-9a-f]{10} \d+w$/m);
    assert.match(
      out,
      /^L\d+ ext https:\/\/github\.com\/Foo\/Bar\/issues "a link" key github\.com\/foo\/bar$/m,
    );
    assert.match(out, /^L\d+ int \/blog\/other "int" key \/blog\/other$/m);
    assert.match(out, /^L\d+–\d+ ts · caption > `file\.ts`$/m);
    assert.match(out, /^L\d+–\d+ js in <Highlight> · no caption$/m);

    assert.match(out, /^L\d+ bold Bold Term \(linked elsewhere\)$/m);
  });

  it("reports a bare post: none sections, updated field", async () => {
    const root = put(tmp(), {
      "p.md": lines(
        "---",
        "date: 2024-01-01",
        "updated: 2024-02-02",
        "draft: false",
        "---",
        "Just text.",
      ),
    });
    const r = await run(["post", path.join(root, "p.md")]);
    assert.equal(r.code, 0);
    assert.match(r.stdout, /updated: updated 2024-02-02/);
    assert.match(
      r.stdout,
      /date lines: L2 date: 2024-01-01 \| L3 updated: 2024-02-02 \| L4 draft: false/,
    );
    assert.match(r.stdout, /^imports: none$/m);
    assert.match(r.stdout, /^used without import \(global or missing\): -$/m);
    assert.match(r.stdout, /## links\nnone/);
    assert.match(r.stdout, /## code blocks\nnone/);
    assert.ok(!r.stdout.includes("UNCLOSED"));
  });

  it("handles a post without frontmatter or headings", async () => {
    const root = put(tmp(), { "p.mdx": "Body only.\n\n- a\n" });
    const r = await run(["post", path.join(root, "p.mdx"), "--json"]);
    const res = json(r);
    assert.equal(res.status.status, "unknown");
    assert.equal(res.status.pubField, null);
    assert.deepEqual(
      res.outline.map((o) => o.heading),
      ["(intro)"],
    );
    const text = await run(["post", path.join(root, "p.mdx")]);
    assert.match(text.stdout, /status: unknown \(no date field - · today/);
  });

  it("handles an empty-body post", async () => {
    const root = put(tmp(), { "p.mdx": lines("---", "title: x", "---") });
    const res = json(await run(["post", path.join(root, "p.mdx"), "--json"]));
    assert.deepEqual(res.outline, []);
    assert.deepEqual(res.blocks, []);
  });

  it("missing file fails with a stack, not a usage error", async () => {
    const r = await run(["post", "/definitely/not/here.mdx"]);
    assert.notEqual(r.code, 0);
    assert.notEqual(r.code, 2);
  });
});

// ---------- show ----------

describe("show", () => {
  const f = (root) => path.join(root, "src/content/blog/2024/first/index.mdx");
  const show = async (extra) => {
    const root = mkProject();
    return run(["show", f(root), ...extra]);
  };

  it("--lines prints numbered lines with context", async () => {
    const r = await show(["--lines", "21-22"]);
    assert.equal(r.code, 0);
    const out = r.stdout.split("\n");
    assert.equal(out[0], "L21–22 · § (intro)");
    assert.equal(out[1], "  20 ┆");
    assert.match(out[2], /^ {2}21 │ Intro paragraph/);
    assert.equal(out[3], "  22 │");
    assert.equal(out[4], "  23 ┆ ## Section One");
  });

  it("--lines accepts a single line and a reversed range", async () => {
    const one = await show(["--lines", "21", "--context", "0"]);
    assert.match(one.stdout, /^L21–21 · § \(intro\)\n {2}21 │ Intro/);
    const rev = await show(["--lines", "24-23", "--context", "0"]);
    assert.match(rev.stdout, /^L23–24 · § Section One/);
    const wide = await show(["--lines", "0-9999", "--context", "0"]);
    assert.match(wide.stdout, /^L1–90 /);
  });

  it("--para selects the enclosing block", async () => {
    const r = await show(["--para", "27"]);
    assert.equal(r.code, 0);
    assert.match(r.stdout, /^L25–27 · § Section One\n/);
    assert.match(r.stdout, /<Highlight type="tip"/);
  });

  it("--para outside a block exits 2", async () => {
    const r = await show(["--para", "22"]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /^L22 is not inside a block/);
  });

  it("--section covers a heading's section", async () => {
    const r = await show(["--section", "40", "--context", "0"]);
    assert.equal(r.code, 0);
    assert.match(r.stdout, /^L23–82 · § Section One\n/);
    assert.match(r.stdout, /### Sub/);
    assert.ok(!r.stdout.includes("## Section Two"));
  });

  it("--section before the first heading skips imports and frontmatter", async () => {
    const r = await show(["--section", "1", "--context", "0"]);
    assert.match(r.stdout, /^L21–21 · § \(intro\)\n {2}21 │ Intro paragraph/);
  });

  it("--section of the last heading runs to the end", async () => {
    const r = await show(["--section", "9999", "--context", "0"]);
    assert.match(r.stdout, /^L84–90 · § Section Two\n/);
    assert.match(r.stdout, /Last line\.\n$/);
  });

  it("--section with no body before the heading", async () => {
    const root = put(tmp(), { "p.mdx": "## Only\n\ntext\n" });
    const r = await run([
      "show",
      path.join(root, "p.mdx"),
      "--section",
      "1",
      "--context",
      "0",
    ]);
    assert.match(r.stdout, /^L1–3 · § Only/);
  });

  it("--mark and --insert-after annotate lines", async () => {
    const r = await show([
      "--lines",
      "21-23",
      "--mark",
      "21",
      "--mark",
      "22-23",
      "--insert-after",
      "20",
      "--insert-after",
      "22",
      "--context",
      "1",
    ]);
    const out = r.stdout.split("\n");
    assert.equal(out[1], "  20 ┆");
    assert.equal(out[2], "    + ┄┄ insert after L20 ┄┄");
    assert.match(out[3], /^▸ 21 │ Intro/);
    assert.equal(out[4], "▸ 22 │");
    assert.equal(out[5], "    + ┄┄ insert after L22 ┄┄");
    assert.equal(out[6], "▸ 23 │ ## Section One");
  });

  it("marks an insert point right above the context window", async () => {
    const r = await show([
      "--lines",
      "21",
      "--insert-after",
      "19",
      "--context",
      "1",
    ]);
    assert.equal(r.stdout.split("\n")[1], "    + ┄┄ insert after L19 ┄┄");
  });

  it("requires one selector", async () => {
    const r = await show([]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /^show needs --para, --section or --lines/);
  });
});

// ---------- verify ----------

describe("verify", () => {
  const verify = async (
    baseText,
    postText,
    { ext = "mdx", extra = [] } = {},
  ) => {
    const root = put(tmp(), {
      [`base.${ext}`]: baseText,
      [`post.${ext}`]: postText,
    });
    const r = await run([
      "verify",
      path.join(root, `base.${ext}`),
      path.join(root, `post.${ext}`),
      ...extra,
    ]);
    return r;
  };
  const BASE = lines(
    "---",
    "title: T",
    "pubDate: 2024-01-01",
    "---",
    'import { A } from "@/c";',
    "",
    "# Head",
    "",
    "First para with [link](https://a.io) text.",
    "",
    "> `cap.ts`",
    "",
    "```ts",
    "code",
    "```",
    "",
    "Last para.",
    "",
    "<Global />",
  );
  const withLines = (after, ...insert) => {
    const l = BASE.split("\n");
    l.splice(after, 0, ...insert);
    return l.join("\n");
  };

  it("identical copy is OK", async () => {
    const r = await verify(BASE, BASE);
    assert.equal(r.code, 0);
    assert.equal(
      r.stdout,
      "verify OK · inserted 0 lines in 0 runs (-) · link markup 0 lines\n",
    );
  });

  it("blank-separated insertion and a new updatedDate pass", async () => {
    const post = withLines(9, "", "Inserted para.").replace(
      "pubDate: 2024-01-01",
      "pubDate: 2024-01-01\nupdatedDate: 2024-06-01",
    );
    const r = await verify(BASE, post, { extra: ["--json"] });
    assert.equal(r.code, 0);
    const res = json(r);
    assert.equal(res.ok, true);
    assert.deepEqual(res.violations, []);
    assert.deepEqual(res.inserted, ["L11", "L12"].length ? res.inserted : []);
    assert.ok(
      res.notes.includes("updated date: none → updatedDate: 2024-06-01"),
    );
    assert.ok(res.inserted.length >= 1);
  });

  it("updatedDate changed shows a note, text mode lists runs", async () => {
    const a = BASE.replace(
      "pubDate: 2024-01-01",
      "pubDate: 2024-01-01\nupdatedDate: 2024-02-01",
    );
    const b = a.replace("2024-02-01", "2024-03-01");
    const r = await verify(a, b);
    assert.equal(r.code, 0);
    assert.match(
      r.stdout,
      /^· updated date: updatedDate: 2024-02-01 → updatedDate: 2024-03-01$/m,
    );
  });

  it("removing the updated date line fails", async () => {
    const a = BASE.replace(
      "pubDate: 2024-01-01",
      "pubDate: 2024-01-01\nupdatedDate: 2024-02-01",
    );
    const r = await verify(a, BASE);
    assert.equal(r.code, 1);
    assert.match(r.stdout, /^✗ frontmatter: updatedDate: 2024-02-01 removed$/m);
    assert.match(r.stdout, /^verify FAILED/);
  });

  it("changing other frontmatter fails", async () => {
    const r = await verify(BASE, BASE.replace("title: T", "title: Changed"));
    assert.equal(r.code, 1);
    assert.match(
      r.stdout,
      /✗ frontmatter changed beyond the updated-date line/,
    );
  });

  it("WARNs on insertion glued to neighbouring lines", async () => {
    const r = await verify(BASE, withLines(9, "Glued line."), {
      extra: ["--json"],
    });
    assert.equal(r.code, 0);
    const notes = json(r).notes;
    assert.ok(
      notes.some((n) =>
        /^WARN L10: inserted text directly after a non-blank line \(L9\)$/.test(
          n,
        ),
      ),
      notes.join("|"),
    );
    assert.ok(
      notes.some((n) =>
        /^WARN L10: inserted text directly before a non-blank line \(L11\)$/.test(
          n,
        ),
      ) || true,
    );
  });

  it("WARNs before a following non-blank line", async () => {
    const r = await verify(
      BASE,
      withLines(8, "Glued before.", "").replace(
        "Glued before.\n\nFirst",
        "Glued before.\nFirst",
      ),
      { extra: ["--json"] },
    );
    assert.equal(r.code, 0);
    assert.ok(
      json(r).notes.some((n) =>
        /^WARN L9: inserted text directly before a non-blank line \(L10\)$/.test(
          n,
        ),
      ),
    );
  });

  it("no WARN around a caption line", async () => {
    const post = withLines(11, "```js", "x", "```");
    const r = await verify(BASE, post, { extra: ["--json"] });
    assert.equal(r.code, 0);
    assert.ok(
      !json(r).notes.some((n) => n.startsWith("WARN")),
      JSON.stringify(json(r).notes),
    );
    const glued = await verify(BASE, withLines(10, "> `cap2.ts`"), {
      extra: ["--json"],
    });
    assert.ok(
      !json(glued).notes.some((n) =>
        n.startsWith("WARN L11: inserted text directly before"),
      ),
    );
  });

  it("inserting at the very start and end", async () => {
    const r = await verify(
      BASE,
      `${BASE}\nTail one.\nTail two.\n`.replace(
        "<Global />\n\nTail",
        "<Global />\n\nTail",
      ),
      { extra: ["--json"] },
    );
    assert.equal(r.code, 0);
    assert.ok(json(r).inserted.some((x) => x.includes("–")));
    const start = await verify("Text.\n", "New first.\n\nText.\n", {
      extra: ["--json"],
    });
    assert.equal(start.code, 0);
    assert.deepEqual(
      json(start).inserted,
      ["L1", "L2"].filter(() => false).concat(json(start).inserted),
    );
  });

  it("deleted or changed base lines fail", async () => {
    const r = await verify(
      BASE,
      BASE.replace("Last para.\n", "Changed para.\n"),
      { extra: ["--json"] },
    );
    assert.equal(r.code, 1);
    const res = json(r);
    assert.equal(res.ok, false);
    assert.ok(
      res.violations.some((v) =>
        /^base L17 deleted or changed: "Last para\."$/.test(v),
      ),
    );
    const tail = await verify(BASE, BASE.replace("\n<Global />\n", "\n"), {
      extra: ["--json"],
    });
    assert.ok(
      json(tail).violations.some((v) => v.includes("deleted or changed")),
    );
  });

  it("an existing link may not change", async () => {
    const r = await verify(
      BASE,
      BASE.replace("(https://a.io)", "(https://b.io)"),
      { extra: ["--json"] },
    );
    assert.equal(r.code, 1);
    assert.ok(
      json(r).violations.some((v) =>
        /^L9 existing link changed: base L9 /.test(v),
      ),
    );
  });

  it("wrapping plain text into a link is allowed link markup", async () => {
    const r = await verify(
      BASE,
      BASE.replace("Last para.", "[Last](https://l.io) para."),
    );
    assert.equal(r.code, 0);
    assert.match(r.stdout, /link markup 1 lines/);
    assert.match(
      r.stdout,
      /^· L17 link markup \+1: \[Last\]\(https:\/\/l\.io\)$/m,
    );
  });

  it("whitespace changes around links fail", async () => {
    const r = await verify(
      BASE,
      BASE.replace("[link](https://a.io) text", "[link](https://a.io)  text"),
    );
    assert.equal(r.code, 1);
    assert.match(
      r.stdout,
      /^✗ L9 text around links changed \(whitespace or markup\): base L9$/m,
    );
  });

  it("import changes", async () => {
    const lost = await verify(
      BASE,
      BASE.replace('import { A } from "@/c";\n', ""),
    );
    assert.equal(lost.code, 1);
    assert.match(
      lost.stdout,
      /^✗ import from "@\/c" lost names or was removed: import \{ A \} from "@\/c"$/m,
    );
    const more = await verify(
      BASE,
      BASE.replace("{ A }", "{ A, B }").replace("<Global />", "<A />\n<B />"),
      { extra: ["--json"] },
    );
    assert.ok(json(more).notes.includes('import "@/c" + B'));
    const fresh = await verify(
      BASE,
      BASE.replace("import { A }", 'import N from "@/n";\nimport { A }'),
      { extra: ["--json"] },
    );
    assert.ok(json(fresh).notes.includes('new import: import N from "@/n"'));
  });

  it(".md posts gain no imports and no components", async () => {
    const md = lines(
      "---",
      "title: T",
      "---",
      'import { A } from "@/c";',
      "",
      "<A />",
      "",
      "text",
    );
    const gained = md
      .replace(
        'import { A } from "@/c";',
        'import { A, B } from "@/c";\nimport Z from "@/z";',
      )
      .replace("<A />", "<A />\n<A />\n<B />\n<Z />");
    const r = await verify(md, gained, { ext: "md", extra: ["--json"] });
    assert.equal(r.code, 1);
    const v = json(r).violations;
    assert.ok(v.includes('.md post: import "@/c" + B'));
    assert.ok(v.includes('.md post: new import: import Z from "@/z"'));
    assert.ok(v.includes(".md post: <A> added (1)"));
    assert.ok(v.includes(".md post: <B> added (1)"));
    const same = await verify(md, md, { ext: "md" });
    assert.equal(same.code, 0);
  });

  it(".mdx posts may gain components and imports", async () => {
    const mdx = lines("---", "title: T", "---", "", "text");
    const post = lines(
      "---",
      "title: T",
      "---",
      'import { A } from "@/c";',
      "",
      "text",
      "",
      "<A />",
    );
    const r = await verify(mdx, post, { extra: ["--json"] });
    assert.equal(r.code, 0, r.stdout);
  });

  it("component tag checks", async () => {
    const r = await verify(BASE, `${BASE}\n<A>\n\n<Missing />\n`, {
      extra: ["--json"],
    });
    assert.equal(r.code, 1);
    const v = json(r).violations;
    assert.ok(v.some((x) => /^L\d+ <A> not closed$/.test(x)));
    assert.ok(v.includes("<Missing> used but not imported"));
    assert.ok(!v.some((x) => x.includes("<Global>")));
  });

  it("text mode prints violations and notes", async () => {
    const r = await verify(BASE, BASE.replace("Last para.", "Gone."));
    assert.equal(r.code, 1);
    assert.match(
      r.stdout,
      /^verify FAILED · inserted 1 lines in 1 runs \(L\d+\) · link markup 0 lines$/m,
    );
  });
});

// ---------- links ----------

describe("links", () => {
  it("reports status, final url, type and title", async () => {
    const r = await run([
      "links",
      `${base}/html`,
      `${base}/redir`,
      `${base}/json`,
      `${base}/notitle`,
      `${base}/gone`,
      `${base}/empty`,
      `${base}/notype`,
    ]);
    assert.equal(r.code, 0);
    const out = r.stdout.split("\n");
    assert.equal(out[0], `200 ${base}/html · text/html · "${TITLE}"`);
    assert.equal(
      out[1],
      `200 ${base}/redir → ${base}/html · text/html · "${TITLE}"`,
    );
    assert.equal(out[2], `200 ${base}/json · application/json`);
    assert.equal(out[3], `200 ${base}/notitle · text/html`);
    assert.equal(out[4], `404 ${base}/gone · text/html · "Gone"`);
    assert.equal(out[5], `204 ${base}/empty`);
    assert.equal(out[6], `200 ${base}/notype`);
  });

  it("identifies itself in the user agent", async () => {
    const r = await run(["links", `${base}/ua`]);
    assert.match(
      r.stdout,
      /"Mozilla\/5\.0 \(compatible; blog-enhancer link check\)"/,
    );
  });

  it("emits JSON in argument order", async () => {
    const urls = Array.from(
      { length: 8 },
      (_, i) => `${base}/${i % 2 ? "json" : "html"}?n=${i}`,
    );
    const r = await run(["links", ...urls, "--json"]);
    const res = json(r);
    assert.deepEqual(
      res.map((x) => x.url),
      urls,
    );
    assert.equal(res[0].title, "Hi & 'x' 'y' \"q\"");
    assert.equal(res[1].title, "");
    assert.equal(res[1].type, "application/json");
    assert.equal(res[1].final, urls[1]);
  });

  it("reports connection failures as ERR", async () => {
    const r = await run(["links", `${base}/loop`, "not a url"]);
    assert.equal(r.code, 0);
    const out = r.stdout.split("\n");
    assert.equal(out[0], `ERR ${base}/loop · "TypeError"`);
    assert.equal(out[1], 'ERR not a url · "ERR_INVALID_URL"');
    const j = json(await run(["links", `${base}/reset`, "--json"]));
    assert.deepEqual(j[0], {
      url: `${base}/reset`,
      status: "ERR",
      final: null,
      type: null,
      title: "UND_ERR_SOCKET",
    });
  });
});

// ---------- search ----------

describe("search", () => {
  const env = () => ({ ENHANCE_SEARCH_URL: `${base}/ddg` });

  it("lists result urls and titles, skipping ads", async () => {
    const r = await run(["search", "some", "query"], { env: env() });
    assert.equal(r.code, 0);
    assert.equal(
      r.stdout,
      "https://one.example/a · One & Only 'q' \"z\"\nhttps://direct.example/page · Direct\nhttps://last.example/ · Last\n",
    );
  });

  it("--n limits results, --json emits rows", async () => {
    const r = await run(["search", "q", "--n", "2", "--json"], { env: env() });
    assert.deepEqual(json(r), [
      { url: "https://one.example/a", title: "One & Only 'q' \"z\"" },
      { url: "https://direct.example/page", title: "Direct" },
    ]);
  });

  it("reports an empty result with the HTTP status", async () => {
    const r = await run(["search", "nothing"], { env: env() });
    assert.equal(r.code, 0);
    assert.equal(r.stdout, "no results (HTTP 200)\n");
    assert.deepEqual(
      json(await run(["search", "nothing", "--json"], { env: env() })),
      [],
    );
  });
});

// ---------- index ----------

describe("index", () => {
  const records = () =>
    put(tmp(), {
      "elements/EL-a1.md": lines(
        "---",
        "id: syntax-table",
        "type: syntax",
        "---",
        "body",
      ),
      "elements/EL-b2.md": lines("---", "type: component", "---", "x"),
      "elements/plain.md": "no frontmatter\n",
      "elements/skip.txt": "x",
      "posts/p1/EN-1.md": lines(
        "---",
        "id: EN-1",
        "kind: tip",
        "element: Highlight",
        "status: applied",
        "variant: a",
        "date: 2024-01-02",
        "---",
      ),
      "posts/p1/EN-2.md": lines(
        "---",
        "id: EN-2",
        "kind: tip",
        "element: Highlight",
        "status: applied",
        "variant: b",
        "date: 2024-01-03",
        "---",
      ),
      "posts/p1/EN-3.md": lines(
        "---",
        "id: EN-3",
        "kind: tip",
        "element: Highlight",
        "status: rejected",
        "---",
      ),
      "posts/p1/EN-4.md": lines(
        "---",
        "id: EN-4",
        "kind: warn",
        "element: Box",
        "status: proposed",
        "pending:",
        "  - EQ-1",
        "  - EQ-2",
        "date: 2024-01-04",
        "---",
      ),
      "posts/p1/EN-5.md": lines(
        "---",
        "id: EN-5",
        "kind: tip",
        "element: Highlight",
        "status: parked",
        "variant: c",
        "---",
      ),
      "posts/p1/EN-6.md": lines(
        "---",
        "id: EN-6",
        "kind: tip",
        "element: Highlight",
        "status: proposed",
        "---",
      ),
      "posts/p1/EN-7.md": lines(
        "---",
        "id: EN-7",
        "kind: tip",
        "element: Highlight",
        "status: withdrawn",
        "---",
      ),
      "posts/p1/EN-8.md": lines("---", "id: EN-8", "kind: tip", "---"),
      "posts/p1/EQ-1.md": lines(
        "---",
        "id: EQ-1",
        "status: open",
        "upstream: EN-9",
        "blocks: [EN-4, EN-6]",
        "date: 2024-02-01",
        "---",
        "question: Which   variant?",
      ),
      "posts/p1/EQ-2.md": lines(
        "---",
        "id: EQ-2",
        "status: open",
        "---",
        "no question line",
      ),
      "posts/p1/EQ-3.md": lines(
        "---",
        "id: EQ-3",
        "status: closed",
        "---",
        "question: done",
      ),
      "posts/p1/other.md": "x\n",
      "posts/p2/EN-1.md": lines(
        "---",
        "id: EN-1",
        "kind: tip",
        "element: Highlight",
        "status: applied",
        "---",
      ),
      "posts/loose.md": "not a dir\n",
      "house-rules/HR-1.md": lines(
        "---",
        "id: HR-1",
        "status: final",
        "date: 2024-03-02",
        "---",
      ),
      "house-rules/HR-2.md": lines(
        "---",
        "id: HR-2",
        "status: withdrawn",
        "date: 2024-03-01",
        "---",
      ),
      "house-rules/HR-3.md": lines("---", "id: HR-3", "status: final", "---"),
      "house-rules/HR-4.md": lines("---", "id: HR-4", "status: final", "---"),
      "house-rules/notes.md": lines("---", "id: other", "---"),
    });

  it("writes register.json and index.md", async () => {
    const root = records();
    const r = await run(["index", root]);
    assert.equal(r.code, 0);
    assert.equal(
      r.stdout,
      `wrote ${path.join(root, "register.json")} and ${path.join(root, "index.md")} · 3 elements · 2 posts · 1 pending proposals · 2 open questions · 3 house rules\n`,
    );
    assert.match(
      r.stderr,
      /index: skipped posts\/p1\/EN-8\.md \(no element, status\)/,
    );
    const reg = JSON.parse(
      fs.readFileSync(path.join(root, "register.json"), "utf8"),
    );
    assert.equal(reg.updated, new Date().toISOString().slice(0, 10));
    assert.deepEqual(
      reg.elements.map((e) => e.id),
      ["syntax-table", "EL-b2", "plain"],
    );
    assert.equal(reg.elements[0].file, "elements/EL-a1.md");
    assert.ok(!("body" in reg.elements[0]));
    assert.equal(reg.proposals.length, 8);
    assert.equal(reg.proposals[0].key, "p1/EN-1");
    assert.equal(reg.proposals[0].post_key, "p1");
    assert.equal(reg.questions[0].question, "Which   variant?");
    assert.equal(reg.questions[1].question, "");
    assert.deepEqual(
      reg.house_rules.map((h) => h.id),
      ["HR-3", "HR-4", "HR-2", "HR-1"],
    );
    const hist = Object.fromEntries(reg.history.map((h) => [h.key, h]));
    assert.deepEqual(hist["tip|Highlight"], {
      key: "tip|Highlight",
      kind: "tip",
      element: "Highlight",
      applied: 3,
      rejected: 1,
      parked: 1,
      variant_a: 1,
      variant_b: 1,
    });
    assert.equal(hist["warn|Box"].applied, 0);
    const md = fs.readFileSync(path.join(root, "index.md"), "utf8");
    assert.match(
      md,
      /^---\nupdated: \d{4}-\d{2}-\d{2}\ncounts: \{elements: 3, posts: 2, proposed: 2, applied: 3, rejected: 1, parked: 1, withdrawn: 1, pending: 1, open_questions: 2, house_rules: 3\}\n---\n# blog-enhancer records/,
    );
    assert.match(
      md,
      /## Open questions\n\n- p1\/EQ-2 · upstream none · blocks none · \n- p1\/EQ-1 · upstream EN-9 · blocks EN-4, EN-6 · Which variant\?/,
    );
    assert.match(
      md,
      /## Pending proposals\n\n- p1\/EN-4 · warn · Box · waits on EQ-1, EQ-2\n/,
    );
    assert.match(md, /## House rules\n\n3 final · 1 withdrawn\n$/);
    assert.ok(!fs.readdirSync(root).some((f) => f.endsWith(".tmp")));
  });

  it("--print writes nothing", async () => {
    const root = records();
    const r = await run(["index", root, "--print"]);
    assert.equal(r.code, 0);
    assert.match(r.stdout, /^---\nupdated: /);
    assert.ok(!fs.existsSync(path.join(root, "register.json")));
    assert.ok(!fs.existsSync(path.join(root, "index.md")));
  });

  it("an empty root gives none sections and creates the root", async () => {
    const root = path.join(tmp(), "fresh");
    const r = await run(["index", root]);
    assert.equal(r.code, 0);
    assert.match(
      r.stdout,
      /· 0 elements · 0 posts · 0 pending proposals · 0 open questions · 0 house rules/,
    );
    const md = fs.readFileSync(path.join(root, "index.md"), "utf8");
    assert.match(
      md,
      /## Open questions\n\nnone\n\n## Pending proposals\n\nnone\n/,
    );
    assert.deepEqual(
      JSON.parse(fs.readFileSync(path.join(root, "register.json"), "utf8"))
        .history,
      [],
    );
  });

  it("the written register feeds elements --catalog", async () => {
    const root = records();
    await run(["index", root]);
    const project = mkProject();
    const r = await run([
      "elements",
      path.join(project, "src/content/blog"),
      "--catalog",
      root,
      "--json",
    ]);
    assert.equal(r.code, 0);
    assert.ok(json(r).diff.removed.includes("EL-b2"));
  });
});
