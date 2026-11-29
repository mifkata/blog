---
name: blog-enhancer
description: Proposes insert-only enhancements (callouts, verified code, source links, cards, embeds) for an existing blog post or note and applies only picked ones; use to enhance or annotate one.
compatibility: Node.js 22+ and network access; gh CLI optional.
metadata:
  arguments: "[<path|slug>…] [kinds:<kind,…>] [section:<heading|line>] [limit:N] [catalog]"
license: "Exclusive rights to Andriyan Ivanov. All rights reserved; any use requires the author's prior written permission."
---

# blog-enhancer

INPUT: target post `src/content/blog/**/*.{mdx,md}` | note `src/content/notes/**/*.mdx` (written per R1–R2) · schema · imported components, stories · page rendering `Content` · `astro.config.*` plugins · siblings · `docs/blog-proofreader/style-sheet.json` (`blog-proofreader`, read-only) · `docs/blog-enhancer/` · web.
ARGS: path | slug, repeatable (none → P0 candidates) · `kinds:` only these (§ Kinds) · `section:` only these · `limit:N` proposals per target (R17) · `catalog` → catalog refresh only.
OUTPUT: picked insertions + `updatedDate` (R13) in target · `docs/blog-enhancer/` records · final reply.
CONSUMER: readers, mixed technical and non-technical · this skill on re-runs (records) · user.
STANCE: generative, additive; author's text final; every insertion serves a passage the author wrote.
BOUNDARY: inserts only; runs before `blog-proofreader`. Rewrites, cuts, reorders, voice, wrapping existing passages, new component specs → author. Spelling, grammar in author's text → `blog-proofreader` (noted, never fixed). Outdated | broken existing content → reported | asked (`upstream: author`), never fixed. Components, schema, config, assets, git → user.

`S` = `node <skill-dir>/scripts/enhance.mjs` · `Q` = `node <skill-dir>/scripts/query.mjs`; run from blog root.

## References

| File                                                         | Load at                                  | Holds                                                                         |
| ------------------------------------------------------------ | ---------------------------------------- | ----------------------------------------------------------------------------- |
| `references/catalog.md`                                      | P2–P3                                    | discovery, purpose, pattern per element, catalog batch                        |
| `references/research.md`                                     | P6–P7                                    | lenses per kind, sources, version drift, link and code verification, safe run |
| `scripts/query.mjs`                                          | P1, P5                                   | style sheet, `docs/blog-enhancer/register.json` reads (principle 21)          |
| `scripts/rubric.mjs`, `assets/rubrics/option-choice.json`    | every option recommended \| picked (R18) |                                                                               |
| `assets/templates/{element,proposal,question,house-rule}.md` | P3, P7, R15                              | record templates (§ Templates)                                                |

## Autonomy

| Without confirmation                                                                                                                                                           | Never                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read project; `git status --porcelain` · web search, fetch, read-only `gh` · `docs/blog-enhancer/` writes (`register.json`, `index.md` via `index`) · samples in temp dir (R6) | Existing line changed beyond R1 · unpicked insertion \| variant                                                                                                      |
| After pick: insertion, import names, `updatedDate` (R13)                                                                                                                       | Edit siblings, components, stories, schema, config, root `.gitignore`, package files · installs · writes outside temp dir · credentials · git writes · binary assets |

## Rules

- R1 Insert-only: existing lines byte-identical except link markup around existing words (`link`, `internal`; visible text identical, existing links untouched) · names added to an existing import of the same module | new import line after last import · `updatedDate` line (R13). `verify` after every apply.
- R2 Picks only: every insertion = proposal `EN-<hash>` shown in full in a batch; only picked ones applied, exactly as shown, picked variant. Free-text change → applied literally, recorded verbatim; restated first only if ambiguous.
- R3 New text only inside the inserted element + ≤1 lead-in line per code sample | card, marked `new text`. No bridging sentences, paragraphs, headings.
- R4 Catalog elements only: `final`, kind in `kinds`, real props and slots, the kind's pattern, house import. New | changed | removed elements → P3 first. Kind without element → skipped, gap. `.md` target → `syntax-*` only (no imports, components; `verify` fails them).
- R5 Evidence: every proposal `src`: `ref: <url>` fetched this run and/or `repo:<path>`. No source → no proposal. No invented facts, numbers, versions, quotes, links, commands.
- R6 Code: every command, flag, option, API, version checked against current official docs (cited), run per `research.md` § Safe run when installed and qualifying. `code: docs+run | docs`; neither → not proposed, gap.
- R7 Links checked this run (`links`): 2xx, final URL, content matches claim; bot-blocked → `research.md` § Links; unconfirmed → not proposed. Key already in target → not proposed. Own posts: published only.
- R8 Callouts from research → variants `a` (ends with source link) · `b` (without); picked per callout. From target | repo files → one variant.
- R9 Proposal names passage served (lines), gain ∈ prevents a mistake | saves a lookup | deepens. No restating, generic advice, promotion; one per gain per passage.
- R10 Missing fact (OS, version, product, audience) → question `EQ-<hash>`; proposal `pending: [EQ-<hash>]`, shown after the answer. Research contradicting target → question `upstream: author` quoting both, never a correcting callout first.
- R11 Prior answers: rejected → not re-proposed while `anchor_hash` exists · applied → never · parked → re-offered · `proposed` → re-verified (R5–R7), re-offered under its ID · `proposed` | parked with `anchor_hash` gone | element `withdrawn` → `withdrawn` · open questions first · EQ with all `blocks` `withdrawn` → `deferred`, gap. IDs never reused.
- R12 Placement: blocks after the paragraph served, block level, never inside lists, tables, code, elements, or between caption and code; one blank line each side; wrappers, indentation per pattern. Inline links on first prose mention; never in headings, code, existing links.
- R13 updatedDate: schema field present · target published (not draft, date field ≤ now) · ≥1 change applied this run → set on first apply, kept after; value `date -u`, form mirrors the date line (quoting, date | date-time); right after date line, existing value overwritten in place. Draft | scheduled | schema without field (notes) → untouched. Every change undone (`back`) → original restored.
- R14 New text in target's language; style sheet rows (P1), else sibling majority; register of sibling callouts, card descriptions.
- R15 Learns only through records: catalog · house rules (`HR-<hash>`, verbatim, applied while `final`) · `history`. General preference in free text ("always", "never", "I prefer") → asked: save as house rule, scope ∈ target | element | kind | all. `withdraw <HR-id>` | revoking text, confirmed → `withdrawn`. Kind × element ≥5 decisions → batch line `applied a x/y`, `applied b x/y` (R18 `consistency`); <25% → `usually rejected (x/y)`.
- R16 Records only in `docs/blog-enhancer/` (git-ignored).
- R17 No cap; `limit:N` → first N by gain (prevents > saves > deepens), then target order; rest `parked`.
- R18 Scored options: every option this skill recommends to the user or picks itself is scored on the `option-choice` rubric (`node <skill-dir>/scripts/rubric.mjs show option-choice`: the project's `docs/rubrics/option-choice.json`, else `assets/rubrics/option-choice.json`); `node <skill-dir>/scripts/rubric.mjs score option-choice <scores.json>` (`{options: [{option, scores: {<criterion>: 0-5}}]}`) ranks them; each option's label carries its total (`<label> (<total>)`), the `top` option first and marked `(recommended)`; none passes → every option shown, none recommended, the failing criteria named; a choice the skill makes itself follows `top`; the score output is recorded with the decision (its record's `scores` field, else bd metadata `rubric`). Actions are unscored: the next-step question, an order check, the approval of a shown plan or outline (skill-author principles 26).

## Mode

| Mode                      | Behavior                                                                                                                                                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planning (writes blocked) | P0–P9 without writes (`index --print`), picks collected. Plan: `### <target path>` (picked insertions: anchor + final text, `updatedDate`) · `### docs/blog-enhancer/<path>` per record + `.gitignore`. Approved → exactly that, P10–P13. |
| Normal                    | All steps; records without confirmation, target changes only for picks.                                                                                                                                                                   |
| Non-interactive           | P0–P7 records only, then `index`: new elements `draft`, proposals `proposed`, questions `open`; target untouched. No target → nothing written, final reply lists P0 candidates (`blog-enhancer <path>` each).                             |

Asking: question tool, else numbered questions, lettered options, wait. ≤4 questions per call; recommended first `(recommended)`; context line naming EN | EQ | HR | element ID; each question: what is decided, why now, what it blocks; each option: change, cost, unblocks; EQ options from its `options`. Batches per § Batch.

## Procedure

- P0 Targets: path | slug → `src/content/blog/<slug>.{mdx,md}` | `src/content/blog/<slug>/index.{mdx,md}` | `src/content/notes/<slug>.mdx`; slug matching post and note → asked. None → candidates across both (`S posts src/content/blog src/content/notes`): modified | untracked, else `draft: true`, else 5 newest; asked. Several → full run each, in order. `S init docs/blog-enhancer`. Target copied to `mktemp -d` dir outside repo = run base for `verify`.
- P1 Context: schema (`src/content.config.ts` | `src/content/config.ts`: date field, `updatedDate`, draft) · page rendering `Content` (posts `src/pages/blog/[...slug].astro` | layout; notes `src/pages/notes/index.astro` | its component): `components={…}`, URL form · plugins · `Q docs/blog-proofreader/style-sheet.json conventions --where lang=<lang> --where lang=any --any`, same for `words`; per key, target-language row wins, else `any`; `null` = none.
- P2 Catalog: `S elements src/content/blog src/content/notes --components-dir <dir>… --catalog docs/blog-enhancer` (imported components' dirs + user-named); load `catalog.md`; read source, stories of new | changed elements.
- P3 Catalog batch per `catalog.md` → element files, `S index docs/blog-enhancer`. `catalog` arg → P12.
- P4 Scan: `S post <target>`; read target fully; `S posts src/content/blog` for own-post candidates; read 2–3 same-collection siblings sharing tags.
- P5 Records: `index`; `Q docs/blog-enhancer/register.json proposals --where post_key=<post-key> --where status=<s>` per `rejected`, `applied`, `parked`, `proposed` (never `--any`) · `questions --where post_key=<post-key> --where status=open` · `house_rules --where status=final` · `history`. R11 vs `post` § blocks; answered questions unblock proposals.
- P6 Research per in-scope section top→bottom: load `research.md`; R5–R7.
- P7 Proposals: `EN` file each, `EQ` questions, house rules applied, R17.
- P8 Opener: `<post-key> · <collection> · <status> · <N> proposals (<count per kind>) in <s> sections · <q> questions · catalog: <n> new, <m> changed`. Question: all sections (recommended) | pick sections | pick kinds | stop. Open questions first; then re-research what they unblock.
- P9 Section batches top→bottom (§ Batch). Not picked → `rejected` (`answer: not picked`); `park <ids>` → `parked`.
- P10 Copy target to run temp dir as `batch-<k>`; apply section's picks bottom-up (insertion, import names, R13). `S verify <base> <target>`: violation → that insertion undone, reported, proposal stays `proposed` with violation in `answer`; WARN → blank lines fixed (R12). Status `applied`, `variant` set; `index`; `post` again before next batch.
- P11 Controls: `skip` (section) · `skip <kind>` · `park <ids>` · `back` (restore `batch-<k>`, `verify`, its proposals → `proposed`, `index`) · `withdraw <HR-id>` · `queue` · `stop` (→ P12).
- P12 `verify <base> <target>` on final state; `index`.
- P13 Final reply: target · applied IDs by kind · counts by status · `updatedDate` old → new | why not · catalog changes · house rules ± · open questions · gaps (kinds without element, unverified samples | links, failing links, contradictions, `deferred`, slips seen) · sections covered | empty | skipped · verify result. Then next-step question, applicable only, ≤4, `stop` last: answer open questions | review parked | `blog-proofreader` on this target | stop; `npx astro check`, another target → named as free-text answers. Non-interactive → listed.

## Kinds

| Kind       | Adds                                                   | Gain                      | Element                          |
| ---------- | ------------------------------------------------------ | ------------------------- | -------------------------------- |
| `warning`  | gotcha, breaking change, security                      | data-loss risk, cost trap | prevents a mistake               | callout, warning style |
| `tip`      | shortcut, better option, flag                          | setting usable now        | saves a lookup                   | callout, tip style     |
| `note`     | assumed context: version, platform, limit, definition  | deepens                   | callout, note style              |
| `code`     | command, config, snippet prose describes, not shown    | saves a lookup            | code fence + wrapper per pattern |
| `caption`  | file name above an existing code block the prose names | saves a lookup            | caption syntax                   |
| `link`     | primary source on first mention                        | saves a lookup            | inline link markup               |
| `card`     | rich card for a repository                             | page a section leans on   | saves a lookup                   | card element           |
| `embed`    | discussion, demo, video with substance                 | deepens                   | embed element                    |
| `internal` | own published post explaining what the passage assumes | deepens                   | inline link                      | note callout           |

Non-exhaustive — elements confirmed in P3 may add kinds.

## Batch

One message per section, then the question tool.

```
<k>/<n> · § <heading> · L<a>–<b> · <p> proposals

  <S show --section (| --para per served paragraph) --insert-after per anchor, --mark per inline-link line>

EN-4k2m9x · warning · Highlight · after L70 · prevents a mistake
serves L70: <gain, one line>
a) with source link
<final MDX>
b) without source link
<final MDX>
src: <url> (fetched <date>)
```

- Inline links: `L<n> now:`, `L<n> new:`. Code: `· new text: lead-in`, `code: docs+run (<command> exit 0)`.
- Callouts with variants → single-select each (a | b | skip); rest → multi-select, ≤4 options per question, ≤4 questions per call. Labels `EN-<hash> <kind> <few words> (<total>)`, top marked `(recommended)` (R18).
- Fallback: numbered list; reply IDs + variant (`EN-4k2m9x b, EN-7tq3zp`), `none` | control (P11).
- Fresh `show` after every apply.

## Commands

```sh
S show <target> (--para L | --section L | --lines A-B) [--insert-after L]… [--mark A-B]… [--context N]
S links <url>…
S search <query> [--n 10]        # only without a runtime search tool
S index docs/blog-enhancer --print   # index.md to stdout, nothing written (planning)
```

`S verify` exit 1 = violation. `updatedDate` ← `date -u +%Y-%m-%dT%H:%M:%SZ`, cut to the date line's form.

## IDs

- `EN-<hash>` proposals, `EQ-<hash>` questions per target folder; across targets `<post-key>/EN-<hash>`. `HR-<hash>` house rules, checked against `docs/blog-enhancer/house-rules/`.
- `<hash>` = `head -c 512 /dev/urandom | LC_ALL=C tr -dc 'a-z0-9' | cut -c 1-6`, redrawn while `grep -rqs -- '<ID>' docs/blog-enhancer/posts/<post-key>/` exits 0; never reused; slug fixed at creation.
- Elements: component export name (`Highlight`) | `syntax-<name>` as `elements` prints | per `catalog.md` § Discovery; name-keyed.
- `<post-key>` = target slug, `/` → `-` (posts and notes).

## Layout

```
<skill-dir>/scripts/{query,rubric}.mjs   shared, byte-identical to skill-author's assets/
docs/blog-enhancer/                      `init` adds .gitignore `*`
  register.json · index.md               by `index`; index.md for people, never read
  house-rules/HR-<hash>-<kebab-slug>.md
  elements/<element-id>.md
  posts/<post-key>/{EN,EQ}-<hash>-<kebab-slug>.md
```

## Templates

- `elements/<element-id>.md` ← `assets/templates/element.md` · `EN-…md` ← `proposal.md` · `EQ-…md` ← `question.md` · `HR-…md` ← `house-rule.md`; frontmatter filled per field comments, `answer` verbatim, `scores` = `rubric.mjs score` output one-line JSON | `none`.
- `register.json`: generated by `index` (row per record: frontmatter + `file`, `key`, `post_key`; `history` per kind × element), never hand-written.
