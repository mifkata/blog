# catalog

Element catalog `docs/blog-enhancer/elements/`: purpose + house form per element. Built P2–P3; extended when the blog gains, changes, loses an element.

## Discovery

- `elements` (over posts and notes) prints components (file, import, props, slots, stories, hash, files and uses, ≤3 house samples), syntax elements in use (`syntax-code-fence` with languages, wrappers; `syntax-link` once a Markdown link exists), remark | rehype plugins in `astro.config.*` (§ plugins: list, name, module), diff vs catalog: new | changed | removed | unused | unchanged.
- `--components-dir`: dir of every imported component (barrels, component files) + user-named dirs; never-used components listed with 0 uses.
- `components={…}` globals on `Content` override Markdown tags (`a`, `pre`, `blockquote`, headings): shape syntax patterns, not elements.
- Plugins give syntax meaning (blockquote titles above code, alerts, directives, footnotes, external links): plugin source (local) | docs (package) read; meaning → matching `syntax-*` element, `plugin` = module as § plugins prints. Plugin present, syntax unused → new syntax element in batch, approved in P3 before any proposal names it, entry takes that decision's `scores`.
- `unused` = catalog syntax element no file uses, `plugin` still configured. Unchanged | unused → no reading, no question.

## Purpose

Source, stories, samples read; kinds derived (SKILL.md § Kinds).

| Signal                                                                      | Kinds                                     |
| --------------------------------------------------------------------------- | ----------------------------------------- |
| variants note, info, tip, warning, caution, danger; colours mapped to types | `note`, `tip`, `warning`, one per variant |
| `url`/`href` prop rendered as rich link (title, stars, description slot)    | `card`                                    |
| third-party URL as iframe                                                   | embed script                              | `embed`                                                        |
| wraps slot content around code (wrapping, tabs, file name, copy)            | wrapper in `code` pattern                 |
| inline element linking a command, package, person                           | `link` (element instead of markup)        |
| image `src` + caption · `syntax-table` · `syntax-image`                     | `kinds: []` unless user names assets      | a kind                                                         |
| props needing runtime data (entries, dates, object arrays)                  | route                                     | layout only (series, navigation, TOC, hero, comments, related) | `kinds: []` |
| `syntax-link` · `syntax-code-fence` · `syntax-code-caption`                 | `link`, `internal` · `code` · `caption`   |
| `syntax-gfm-alert` · `syntax-directive` · `syntax-footnote`                 | callout kinds · callout kinds · `note`    |

Non-exhaustive — derive others. Purpose outside § Kinds → new kind name proposed in batch.

## Pattern

- One per kind, verbatim from the most used house form in same-collection siblings (props, indentation, inner syntax, house labels `**NOTE:**`, `**TIP:**`), `src: <slug> L<n>`; collection without usage → other collection's form. Minority form for a distinct purpose → that kind's pattern.
- No usage → from stories' args, slots, `src: <stories path>`; batch says so.
- Code: wrapper around ≥60% of sibling fences → part of `code` pattern; language tag as siblings; caption per `syntax-code-caption` | plugin.
- Links: inline | reference style as siblings; own-post URL form from `syntax-link` internal examples + route.

## Batch (P3)

One message: table `element · new|changed|removed · proposed kinds · evidence (uses, sample | story)`; changed → props, slots diff vs element file, whether each pattern holds. Ask (SKILL.md § Mode Asking): approve whole batch (recommended) | adjust (per element: kind options + `not an enhancement`, ≤4 questions per call) | skip (elements stay `draft`, unused this run).

- Answers → element files (`assets/templates/element.md`): `status: final`, `kinds` (`[]` = not an enhancement), patterns, `hash`, `date`, `answer` verbatim, `scores` = batch decision's score output per approved | adjusted element, else `none`.
- Changed, pattern valid → `hash`, `date` updated, kinds kept. Props removed | renamed → patterns rebuilt, shown before saving. Changed with `kinds: []` → hash updated, final reply, not asked.
- Removed → `withdrawn`; other records untouched. Unused → kept. `draft` from non-interactive run → next batch.
