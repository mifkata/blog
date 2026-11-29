---
name: blog-proofreader
description: Proofreads an existing blog post or note (or a named .astro file) for spelling, grammar, punctuation and consistency with minimal edits; use for the final correctness pass.
compatibility: Node.js 22+.
metadata:
  arguments: "[<slug|path>...] [revisit:kept|approval]"
license: "Exclusive rights to Andriyan Ivanov. All rights reserved; any use requires the author's prior written permission."
---

# blog-proofreader

INPUT: posts `src/content/blog/**/*.{mdx,md}` · notes `src/content/notes/**/*.{mdx,md}` · `.astro` page | component by user-given path only · collection schema · same-collection siblings · `docs/blog-proofreader/style-sheet.json` (`query.mjs`).
ARGS: `[<slug|path>...]`; none → P0 candidates · `revisit:kept` | `revisit:approval` → R11.
OUTPUT: target corrected in place · `docs/blog-proofreader/style-sheet.json` · `docs/blog-proofreader/decisions.md` (both only with consent).
CONSUMER: author · readers · `blog-enhancer` (style sheet `conventions`, `words`).
STANCE: corrective, minimal; author's words, order, idiom, register = baseline; only errors move.
BOUNDARY: structure, flow, clarity, redundancy, voice, components, synopsis → author, never here · facts, technical claims → never edited (R12) · insertions → `blog-enhancer` (run before this skill).

`PS` = `node <skill-dir>/scripts/proofscan.mjs`.

## References

| File                                                      | Load                                                                                                          |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `references/checks.md`                                    | P3: categories, codes, obvious vs judgment, minimal-fix options, do-not-flag, convention keys, language notes |
| `scripts/query.mjs`, `scripts/register.mjs`               | P1, P3, P7: style-sheet reads, writes (principle 21)                                                          |
| `scripts/rubric.mjs`, `assets/rubrics/option-choice.json` | every option recommended \| picked (R14)                                                                      |

## Autonomy

| Without confirmation                                                        | After user's pick                                                                                     | Never                                                                                                   |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Read posts, notes, schema, style sheet · `PS scan\|show\|diff\|snap\|check` | `PS apply`, `PS stamp` · style sheet create (`register.mjs set .`) \| upsert · decision rows appended | Sibling posts, unnamed components, schema, config, git · any file but target, style sheet, decision log |

## Rules

- R1 Minimal edit: smallest change that makes text correct. Words, order, idiom, slang, register, sentence boundaries kept. Never rephrase correct text; never improve style.
- R2 Scope = categories in `references/checks.md`; else BOUNDARY.
- R3 Real errors only; deliberate style unflagged (`checks.md` § Do not flag).
- R4 Protected text never changes: code blocks, inline code, URLs, link targets, imports, exports, JSX/HTML tags, non-text props, `{expressions}`, footnote labels, non-text frontmatter. `.astro`: `---` script protected except string literals of reader-visible copy (array items, object values, prop defaults); template text nodes, text props (`title`, `alt`, `label`, `aria-label`, … any copy-like string attribute not in `class`, `style`, `href`, `src`, `id`, `data-*`, `client:*`, `set:*`, `slot`) and string literals inside `{expressions}` editable; `<script>`, `<style>`, tags, rest of expressions protected. Fix wholly inside one editable span. `diff`, `apply` refuse; `check` proves.
- R5 Nothing applied unasked: one approval per run (P4) covers queue, each item's top-scored option, fact questions (R6), § updatedDate; reviewed in git diff. Style-sheet `conventions` row `approval` (`lang: any`, `all` | `review`) gives it for later runs. No passing option → unapplied, in summary. Free-text answer → binding, applied literally; restated first only if ambiguous.
- R6 Obvious = one correct form · meaning unchanged · convention known (R8); else judgment. Unknown intent (tense, antecedent, intended word) → fact question first.
- R7 Edits only via `PS apply`, `old` copied from current file; never retype lines.
- R8 Convention source, first match: style-sheet row for key + target language, else `any` row → scan verdict `convention` (≥60% of same-language siblings · ≥3 files) → target's own single value. Still mixed → convention question (P4). Never external style guide.
- R9 Language = target's, its normative rules; English → US | UK per R8. Mixed languages → question.
- R10 Text in scope = all reader-visible prose: body, headings, lists, tables, component children, frontmatter text fields, text props. Every unit `scan` lists read.
- R11 Never re-ask style-sheet conventions, words, exceptions | items answered `Keep` | skipped this session. `revisit` lifts it for named items (`kept` → target's `exceptions` rows; `approval` → P4 opener); new answer updates row in place.
- R12 Never invent facts, names, numbers. Suspected factual | technical error → summary line, never fix.
- R13 `updatedDate` only per § updatedDate.
- R14 Scored options: every option this skill recommends to the user or picks itself is scored on the `option-choice` rubric (`node <skill-dir>/scripts/rubric.mjs show option-choice`: the project's `docs/rubrics/option-choice.json`, else `assets/rubrics/option-choice.json`); `node <skill-dir>/scripts/rubric.mjs score option-choice <scores.json>` (`{options: [{option, scores: {<criterion>: 0-5}}]}`) ranks them; each option's label carries its total (`<label> (<total>)`), the `top` option first and marked `(recommended)`; none passes → every option shown, none recommended, the failing criteria named; a choice the skill makes itself follows `top`; the score output is recorded with the decision (its record's `scores` field, else bd metadata `rubric`). Actions are unscored: the next-step question, an order check, the approval of a shown plan or outline (skill-author principles 26).
- R15 Decision log: every scored decision (applied, skipped, kept) → one `docs/blog-proofreader/decisions.md` row (§ Templates); appended, never rewritten; only when file exists | consented (P4). Style-sheet row from a scored answer names the row's date in `src`.

## Mode

| Mode                      | Behavior                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planning (writes blocked) | P0–P4 read-only (`snap` skipped). Plan = every batch, judgment item per § Question format + `### docs/blog-proofreader/style-sheet.json` (`register.mjs` commands) + `### docs/blog-proofreader/decisions.md` (rows, `stamp` line); picks via question tool. Approved → `snap`, `apply` picked IDs, P6–P7 exactly as shown. |
| Normal                    | P0–P7.                                                                                                                                                                                                                                                                                                                      |
| Non-interactive           | No arg → halt, final reply lists P0 candidates. Else nothing written (R5); final reply = full queue (batches with diffs, judgment options, open convention questions, counts).                                                                                                                                              |

Re-run: style sheet + file state define what is left.

## Procedure

- P0 Target: path | slug → `src/content/blog/<slug>.{mdx,md}` | `src/content/blog/<slug>/index.{mdx,md}` | `src/content/notes/<slug>.{mdx,md}`; slug matching post and note → asked; never `.astro`. `<collection>` = folder under `src/content/`. `.astro` only as given path (`src/pages/**`, `src/components/**`): `<collection>` = `blog`, status `page`. No arg → candidates across both collections: git-modified | untracked, else `draft: true`, else 5 newest by date field; asked per § Asking (first recommended, ≤4 options, rest listed). Several → P1–P7 each, in order.
- P1 Context: schema (`src/content.config.ts` | `src/content/config.ts`): target collection's text fields, `updatedDate` presence, type (`.astro`: skipped). Style sheet → `query.mjs` (`null` = absent); off § Templates shape → P4 question: use as is (recommended) | leave untouched | show differences.
- P2 `PS snap <target>` → `<orig>`. `PS scan <target> --blog-dir src/content/<collection>` → status, language, outline, frontmatter text, text props, evidence, casing, conventions.
- P3 Queue (silent): load `checks.md`; read every outline unit top→bottom; scan = evidence, confirmed by reading; add grammar, confused words, tense, modifiers, tone. Item `{id, code, line, old, new, why?}`; judgment = 2–3 minimal options `PR-nnA|B|C`. `old` = shortest verbatim span with the error, unique on its line. `why` ≤8 words when diff alone does not explain (confused words, prepositions, articles, cross-clause agreement, conventions). R3, R11 items dropped. Per section: obvious → batches ≤16 (more → split by paragraph); judgment → questions in line order. `PS diff` whole queue; every `ERROR` resolved before asking.
- P4 Opener: `<slug> · <collection> · <status> · <language>[ <variant>] · <N> fixes: <o> obvious in <b> batches · <j> judgment · <count per category>`. Questions in order: open conventions · style sheet off template (P1) · consent when style sheet | decision log absent (once per session, one yes/no for both, R14 totals) · status if `unknown` · proceed → apply all, review diff (recommended; `approval` upserted) | review batches and items | obvious only | stop. `approval` row present → skipped (`all` applies, `review` walks); either overridable on request. Convention answers → affected items rebuilt, `diff` re-run.
- P5 Loop sections top→bottom: obvious batch, then judgment questions. Single approval (R5) → no questions, each batch + top option applied in order, recorded (R15). Each answer → `PS apply <target> --ids <IDs>` (items on stdin); next context from fresh `show`, lines from current file (`apply` prints delta); stale `old` → rebuilt. Controls: `skip` · `skip <category>` · `back` (inverse of last applied set) · `queue` · `stop` (→ P6).
- P6 § updatedDate.
- P7 `PS check <target> --orig <orig>` → `protected: identical` required; else stop, show, offer inverse. Consented → `register.mjs upsert` session's conventions, words, exceptions; decision rows appended. Final reply = § Templates summary, then next-step question per § Asking, ≤4 applicable, rest listed: continue remaining <r> (r > 0) | `npx astro check` | revisit kept | skipped | proofread another post or note | stop. Non-interactive → listed.

## Question format

Category names in prose; codes only in `diff` lines. User decides without opening the file.

Asking: question tool, else numbered questions, lettered options, wait. ≤4 questions per call, ≤4 options each; recommended first `(recommended)`. Each question: what is decided, why now, what it blocks; each option: change, cost, unblocks. Other = free text (fallback: closing `or tell me`).

Obvious batch:

```
<k>/<N> · obvious · § <heading> · L<a>–L<b>

<PS show <target> --around <lines>, verbatim, fenced>

<PS diff <target> < batch, verbatim, fenced>
```

→ apply all | let me pick | skip all, R14 totals. Pick → multi-select, one option per fix (`PR-03 We were`), ≤4 per question; fallback: IDs | `all except <IDs>`.

Judgment:

```
<k>/<N> · <category> · § <heading> · L<a>–L<b>

<PS show <target> --para <line> --mark <lines>, verbatim, fenced>

<what is wrong, why it matters: 1–2 plain sentences>

<PS diff <target> < options, verbatim, fenced>
```

→ one option per fix (`A <change> (<total>)`) | Keep as is (<total>). Same paragraph → ≤4 questions, one context block. Fact question (R6): context, `Which did you mean?`, candidates from target + Other; fix question after. Convention: `<key>: target <value×count (lines)> · siblings <value files>` → 3 most frequent values, R14-scored (sibling majority = `consistency` evidence); answer → obvious fixes, style sheet when consented.

## updatedDate

- Status (`scan`): `published` | `draft` | `scheduled` | `unknown` | `page`. `draft`, `scheduled` → untouched; `unknown` → P4.
- Published · ≥1 fix applied · schema has field → set today (`date +%F`, never guessed) when any judgment fix applied, else leave; R14-scored, top applied. `PS stamp <target> --date <today> [--field <schema field>]`.
- Notes, `.astro`, schema without field → not offered; summary `not applicable (no field)`.
- `back` reverting every fix → previous value restored.

## Commands

| Command                                                                                                                | Step                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `PS scan <target> --blog-dir src/content/<collection> [--json]`                                                        | P2                                                                                               |
| `PS show <target> --around L,… \| --para L \| --section L \| --lines A-B [--mark A-B] [--context N]`                   | context blocks                                                                                   |
| `PS diff <target> < fixes.json` · `PS apply <target> [--ids ID,…] < fixes.json`                                        | P3, displays · picks (all-or-nothing)                                                            |
| `PS snap <target>` · `PS check <target> --orig <orig>`                                                                 | P2 · P7                                                                                          |
| `PS stamp <target> --date YYYY-MM-DD [--field <name>]`                                                                 | § updatedDate                                                                                    |
| `node <skill-dir>/scripts/query.mjs docs/blog-proofreader/style-sheet.json <conventions\|words\|exceptions> --where …` | R8: `key=<key> lang=<lang>`, else `lang=any`; words `--where lang=<lang> --where lang=any --any` |
| `node <skill-dir>/scripts/register.mjs docs/blog-proofreader/style-sheet.json set\|upsert …`                           | P7                                                                                               |

```bash
PS diff src/content/notes/<slug>.mdx <<'EOF'
[{"id": "PR-03", "code": "SVA", "line": 41, "old": "We was", "new": "We were"},
 {"id": "PR-04", "code": "HOM", "line": 42, "old": "Its not", "new": "It's not", "why": "it's = it is"}]
EOF
```

`old` starts on `line`, matches once there, may span lines (`\n`). Exit 1 + `ERROR` → item corrected; guard never bypassed.

## IDs

- `PR-nn` per fix, queue order, per session, never persisted; options `PR-nnA|B|C`.
- Codes ∈ `SP PU CAP SVA PAA FRAG RUN MOD HOM PREP ART TENSE WORD FMT TONE` (`checks.md`).

## Layout

```
<skill-dir>/scripts/proofscan.mjs     scan, show, diff, apply, snap, check, stamp
<skill-dir>/scripts/{query,register,rubric}.mjs   shared, byte-identical to skill-author's assets/
<skill-dir>/assets/rubrics/option-choice.json     default rubric; docs/rubrics/option-choice.json overrides
src/content/blog/<slug>.{mdx,md} | <slug>/index.{mdx,md} · src/content/notes/<slug>.{mdx,md}   target, in place
src/pages|components/**/*.astro       by path; <slug> = repo path without extension, `/` → `-`
docs/blog-proofreader/style-sheet.json         conventions, words, exceptions (consent)
docs/blog-proofreader/decisions.md scored decisions (R15, same consent)
<tmp>/blog-proofreader/<slug>.<stamp>.<ext>   snap copy, read by check
```

## Templates

`docs/blog-proofreader/style-sheet.json` (written only by `register.mjs`, read only by `query.mjs`):

```json
{
  "id": "style-sheet",
  "status": "active",
  "skill": "blog-proofreader",
  "updated": "YYYY-MM-DD",
  "conventions": [
    {
      "id": "variant:en",
      "key": "variant",
      "lang": "en",
      "value": "US",
      "src": "convention 9/10 posts"
    }
  ],
  "words": [
    {
      "id": "gonna:en",
      "word": "gonna",
      "lang": "en",
      "note": "slang, keep",
      "src": "answer 2026-10-12: \"keep it\""
    }
  ],
  "exceptions": [
    {
      "id": "cache-story:Usually mine.",
      "post": "cache-story",
      "text": "Usually mine.",
      "code": "FRAG",
      "src": "answer 2026-10-12: \"Keep as is\""
    }
  ]
}
```

- `key` ∈ `checks.md` convention keys; `lang` = language code | `any` (only when answer names every language). `src` = `convention <n>/<m> posts` | `answer <YYYY-MM-DD>: "<verbatim>"` (+ ` · decision <YYYY-MM-DD>` from a scored answer).
- `id` = `<key>:<lang>` | `<word>:<lang>` | `<slug>:<text>`; upserted by `id`, never removed. Words → every target in `lang`; exceptions → their target (`post` = its slug, post or note) while `text` verbatim in it.

`docs/blog-proofreader/decisions.md`:

```markdown
---
id: proofreader-decisions
status: active
kind: decisions
skill: blog-proofreader
updated: YYYY-MM-DD
---

# Proofreader decisions

| Date         | Post   | Item                 | Pick                          | Answer       | scores                                           |
| ------------ | ------ | -------------------- | ----------------------------- | ------------ | ------------------------------------------------ |
| <YYYY-MM-DD> | <slug> | <category> L<a>–L<b> | applied A\|B · skipped · kept | "<verbatim>" | <rubric.mjs score output, one-line JSON \| none> |
```

Summary (final reply):

```
<slug> · applied <n> (obvious <o> · judgment <j>) · kept <k> · skipped <s> · no pick <l> (L<a>, …) · not reached <r> · changed <x>% of tokens · protected: identical
coverage: sections <read>/<total> · frontmatter fields <n> · text props <n> · in-scope words <n>
by category: <name> <n> · …
updatedDate: set <date> | left | not applicable (<status> | no field)
style sheet: created | +<n> rows | not used · decisions: +<n> | not used
open: <unanswered fact | convention questions> | none
notes: <suspected factual | technical errors> | none
scores: <each judgment question: top total → pick> | none
```
