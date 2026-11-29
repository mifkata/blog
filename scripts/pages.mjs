#!/usr/bin/env node
import { execFile, spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const USAGE = `usage: node scripts/pages.mjs measure <origin> <out.json> <path> […]
       node scripts/pages.mjs compare <base.json> <head.json>
       node scripts/pages.mjs lighthouse <origin> <path> […]
       node scripts/pages.mjs check --serve '<command with {port}>' | --static <dir>
App = this script's parent folder: its quality.json, pages.json, playwright, @axe-core/playwright, node_modules/.bin/lighthouse.
measure: each path from <origin> in Playwright's Chromium → <out.json>: per path status, failed (same-origin script
responses not 2xx), violations[{id, impact, targets}] (axe, WCAG 2.0-2.2 A/AA); prints a summary.
compare: two measure outputs. quality.json "axe" maps each impact (critical, serious, moderate, minor) to blocker | major
| minor | nit; an unknown impact takes the moderate one. Prints axeConfigured, axe[{path, id, impact, target, severity}]
(on head, not on base), preexisting[{path, id, target}], broken[{path, status, failed}] (status null or >= 400 except
/__review-not-found__, or a failed script). No valid "axe" → axeConfigured false, axe and preexisting empty.
lighthouse: quality.json "lighthouse" "runs" runs per path; median per category. Prints per path scores {performance,
accessibility, best-practices, seo} and below[categories other than performance under "floor"], or {error} when its run
fails (the other paths still run). Exit 1: no valid "lighthouse".
check (after the build): serves the app on a free port (--serve: the command, {port} filled, through sh in the app;
--static: that folder through a built-in server), measures every pages.json path and /__review-not-found__, Lighthouse on
entries with "lighthouse": true. pages.json = [{"path": "/", "lighthouse": false}, …]; empty → passes, nothing served.
Prints {pages, broken, axe, lighthouse, passed}. Exit 1: a broken page, an axe severity blocker | major, a Lighthouse
error | category under the floor, an invalid quality.json | pages.json, no answer on / within 120 s.
Exit 2: usage.
`;
const fail = (message, code = 1) => {
  process.stderr.write(message.endsWith("\n") ? message : `${message}\n`);
  process.exit(code);
};
const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const IMPACTS = ["critical", "serious", "moderate", "minor"];
const SEVERITIES = ["blocker", "major", "minor", "nit"];
const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"];
const PROBE = "/__review-not-found__";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};
const median = (values) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const run = promisify(execFile);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const readQuality = () =>
  JSON.parse(readFileSync(join(APP, "quality.json"), "utf8"));

function axeLimits() {
  let axe;
  try {
    axe = readQuality().axe;
  } catch {
    return null;
  }
  return IMPACTS.every((i) => SEVERITIES.includes(axe?.[i])) ? axe : null;
}

function lighthouseLimits() {
  let limits;
  try {
    limits = readQuality().lighthouse;
  } catch (error) {
    fail(`pages: cannot read quality.json in ${APP}: ${error.message}`);
  }
  const { runs, floor } = limits ?? {};
  if (
    !Number.isInteger(runs) ||
    runs < 1 ||
    typeof floor !== "number" ||
    floor < 0 ||
    floor > 100
  ) {
    fail(
      'pages: quality.json "lighthouse" needs integer "runs" >= 1 and "floor" 0-100',
    );
  }
  return { runs, floor };
}

async function measure(origin, paths) {
  const { chromium } = await import("playwright");
  const axe = await import("@axe-core/playwright");
  const AxeBuilder = axe.AxeBuilder ?? axe.default;
  const browser = await chromium.launch();
  const result = {};
  try {
    for (const path of paths) {
      const context = await browser.newContext();
      const page = await context.newPage();
      const responses = [];
      page.on("response", (response) => {
        if (
          response.request().resourceType() === "script" &&
          response.url().startsWith(origin)
        )
          responses.push(response);
      });
      const response = await page.goto(new URL(path, origin).href, {
        waitUntil: "networkidle",
      });
      const failed = [
        ...new Set(
          responses
            .filter((r) => !r.ok())
            .map((r) => `${r.status()} ${new URL(r.url()).pathname}`),
        ),
      ];
      const found = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      result[path] = {
        status: response?.status() ?? null,
        failed,
        violations: found.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          targets: v.nodes.map((n) => n.target.join(" ")),
        })),
      };
      await context.close();
    }
  } finally {
    await browser.close();
  }
  return result;
}

function compare(base, head, impact) {
  const out = {
    axeConfigured: impact !== null,
    axe: [],
    preexisting: [],
    broken: [],
  };
  for (const [path, now] of Object.entries(head)) {
    const expected404 = path === PROBE;
    if (
      now.failed.length > 0 ||
      now.status === null ||
      (now.status >= 400 && !expected404)
    ) {
      out.broken.push({ path, status: now.status, failed: now.failed });
      continue;
    }
    if (impact === null) continue;
    const baseline =
      base[path]?.status < 400 || expected404
        ? (base[path]?.violations ?? [])
        : [];
    const known = new Set(
      baseline.flatMap((v) => v.targets.map((t) => `${v.id}|${t}`)),
    );
    for (const violation of now.violations) {
      for (const target of violation.targets) {
        if (known.has(`${violation.id}|${target}`))
          out.preexisting.push({ path, id: violation.id, target });
        else
          out.axe.push({
            path,
            id: violation.id,
            impact: violation.impact,
            target,
            severity: impact[violation.impact] ?? impact.moderate,
          });
      }
    }
  }
  return out;
}

async function lighthouse(origin, paths, { runs, floor }) {
  const { chromium } = await import("playwright");
  const cli = join(APP, "node_modules", ".bin", "lighthouse");
  const work = mkdtempSync(join(tmpdir(), "pages-lighthouse-"));
  const result = {};
  try {
    for (const path of paths) {
      const samples = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
      let error;
      for (let attempt = 0; attempt < runs && !error; attempt += 1) {
        const out = join(work, `${attempt}.json`);
        try {
          await run(
            cli,
            [
              new URL(path, origin).href,
              "--quiet",
              "--output=json",
              `--output-path=${out}`,
              `--only-categories=${CATEGORIES.join(",")}`,
              "--chrome-flags=--headless=new --no-sandbox",
            ],
            {
              env: { ...process.env, CHROME_PATH: chromium.executablePath() },
              maxBuffer: 64 * 1024 * 1024,
            },
          );
        } catch (failure) {
          const lines = String(failure.stderr ?? "")
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean);
          error =
            lines.find((l) => /error/i.test(l)) ??
            lines.at(-1) ??
            `lighthouse exited ${failure.code}`;
          continue;
        }
        const report = JSON.parse(readFileSync(out, "utf8"));
        for (const c of CATEGORIES)
          samples[c].push(Math.round((report.categories[c]?.score ?? 0) * 100));
      }
      if (error) {
        result[path] = { error };
        continue;
      }
      const scores = Object.fromEntries(
        CATEGORIES.map((c) => [c, median(samples[c])]),
      );
      result[path] = {
        scores,
        below: CATEGORIES.filter(
          (c) => c !== "performance" && scores[c] < floor,
        ),
      };
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return result;
}

const freePort = () =>
  new Promise((done, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

function staticFile(root, pathname) {
  const path = decodeURIComponent(pathname).replace(/^\/+|\/+$/g, "");
  for (const candidate of path === ""
    ? ["index.html"]
    : [path, `${path}.html`, join(path, "index.html")]) {
    const file = resolve(root, candidate);
    if (!file.startsWith(`${root}${sep}`)) return null;
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

async function serve(option, value) {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  if (option === "--static") {
    const root = resolve(APP, value);
    if (!existsSync(root))
      throw new Error(`pages: ${root} does not exist (build first)`);
    const missing = join(root, "404.html");
    const server = createHttpServer((request, response) => {
      let file;
      try {
        file = staticFile(root, new URL(request.url, origin).pathname);
      } catch {
        file = null;
      }
      const body = file ?? (existsSync(missing) ? missing : null);
      response.writeHead(file ? 200 : 404, {
        "content-type":
          (body && TYPES[extname(body)]) ?? "text/plain; charset=utf-8",
      });
      response.end(body ? readFileSync(body) : "not found");
    });
    await new Promise((done, reject) => {
      server.once("error", reject);
      server.listen(port, done);
    });
    return {
      origin,
      close: async () => new Promise((done) => server.close(done)),
    };
  }
  let log = "";
  let exited = null;
  const child = spawn("sh", ["-c", value.replaceAll("{port}", String(port))], {
    cwd: APP,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => {
    log = `${log}${chunk}`.slice(-2000);
  });
  child.stderr.on("data", (chunk) => {
    log = `${log}${chunk}`.slice(-2000);
  });
  child.once("exit", (code, signal) => {
    exited = signal ?? code;
  });
  const signal = (name) => {
    try {
      process.kill(-child.pid, name);
      return true;
    } catch {
      return false;
    }
  };
  const close = async () => {
    if (!signal("SIGTERM")) return;
    for (let i = 0; i < 20 && exited === null; i += 1) await sleep(250);
    signal("SIGKILL");
  };
  for (
    const deadline = Date.now() + 120_000;
    Date.now() < deadline;
    await sleep(250)
  ) {
    if (exited !== null)
      throw new Error(
        `pages: the server exited (${exited}) before answering\n${log}`,
      );
    try {
      await fetch(`${origin}/`, {
        redirect: "manual",
        signal: AbortSignal.timeout(2000),
      });
      return { origin, close };
    } catch {
      continue;
    }
  }
  await close();
  throw new Error(`pages: no answer on ${origin}/ within 120 s\n${log}`);
}

function pageList() {
  let list;
  try {
    list = JSON.parse(readFileSync(join(APP, "pages.json"), "utf8"));
  } catch (error) {
    fail(`pages: cannot read pages.json in ${APP}: ${error.message}`);
  }
  const valid = (entry) =>
    typeof entry?.path === "string" &&
    entry.path.startsWith("/") &&
    [undefined, true, false].includes(entry.lighthouse);
  if (!Array.isArray(list) || !list.every(valid))
    fail(
      'pages: pages.json needs [{"path": "/…", "lighthouse": true | false}, …]',
    );
  return list;
}

async function check(option, value) {
  const list = pageList();
  if (list.length === 0) {
    process.stdout.write(
      `${JSON.stringify({ pages: 0, broken: [], axe: [], lighthouse: {}, passed: true })}\n`,
    );
    return;
  }
  const impact = axeLimits();
  if (impact === null)
    fail(
      'pages: quality.json needs "axe" with critical, serious, moderate, minor → blocker | major | minor | nit',
    );
  const audited = list
    .filter((entry) => entry.lighthouse)
    .map((entry) => entry.path);
  const limits = audited.length > 0 ? lighthouseLimits() : null;
  const server = await serve(option, value);
  let report;
  try {
    const head = await measure(server.origin, [
      ...new Set([...list.map((entry) => entry.path), PROBE]),
    ]);
    const { axe, broken } = compare({}, head, impact);
    const scores = limits
      ? await lighthouse(server.origin, audited, limits)
      : {};
    const passed =
      broken.length === 0 &&
      !axe.some((v) => v.severity === "blocker" || v.severity === "major") &&
      Object.values(scores).every((s) => !s.error && s.below.length === 0);
    report = { pages: list.length, broken, axe, lighthouse: scores, passed };
  } finally {
    await server.close();
  }
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.passed) process.exit(1);
}

const [mode, ...args] = process.argv.slice(2);
try {
  if (mode === "measure" && args.length >= 3) {
    const [origin, out, ...paths] = args;
    const result = await measure(origin, paths);
    writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
    const summary = Object.entries(result).map(([p, r]) => [
      p,
      {
        status: r.status,
        failed: r.failed.length,
        violations: r.violations.length,
      },
    ]);
    process.stdout.write(`${JSON.stringify(Object.fromEntries(summary))}\n`);
  } else if (mode === "compare" && args.length === 2) {
    const [base, head] = args.map((file) =>
      JSON.parse(readFileSync(file, "utf8")),
    );
    process.stdout.write(
      `${JSON.stringify(compare(base, head, axeLimits()), null, 2)}\n`,
    );
  } else if (mode === "lighthouse" && args.length >= 2) {
    const [origin, ...paths] = args;
    const limits = lighthouseLimits();
    process.stdout.write(
      `${JSON.stringify(await lighthouse(origin, paths, limits), null, 2)}\n`,
    );
  } else if (
    mode === "check" &&
    args.length === 2 &&
    ["--serve", "--static"].includes(args[0]) &&
    args[1]
  ) {
    await check(args[0], args[1]);
  } else {
    fail(USAGE, 2);
  }
} catch (error) {
  fail(error.message ?? String(error));
}
