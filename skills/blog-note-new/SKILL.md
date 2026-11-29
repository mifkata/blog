---
name: blog-note-new
description: Starts a new unpublished MDX note in src/content/notes (short, mental or book-review notes) that builds as is; use when asked to create, start or draft a note.
compatibility: Node.js 22+, git and pnpm.
metadata:
  arguments: "[title]"
license: "Exclusive rights to Andriyan Ivanov. All rights reserved; any use requires the author's prior written permission."
---

# blog-note-new

INPUT: user's title, date, tags, body text (args | message) · repo root (`git rev-parse --show-toplevel`).
ARGS: `[title]`; missing title → asked (P0).
OUTPUT: `src/content/notes/<YYYY-MM-DD>-<slug>.mdx`, `draft: true`, written only by `new.mjs` from `assets/note.mdx`.
CONSUMER: author · Astro build (`pnpm exec astro sync`) · `blog-enhancer`, `blog-proofreader` (later runs on the note).
STANCE: neutral scaffolder; author's words verbatim, nothing invented.
BOUNDARY: long-form posts → `blog-post-new` · editing existing notes → author, `blog-enhancer`, `blog-proofreader`.

`<new>` = `node <skill-dir>/scripts/new.mjs` (any folder inside the repo).

## Rules

- R1 Only a missing title is asked; a note has no description, synopsis, hero image.
- R2 Body = user's text verbatim (temp file → `--body-file <path>`, or `--body-file -` on stdin); never rewritten; never invented opinions, ratings, review text. No body → template placeholder.
- R3 Book note | book-review note | note about a book the user read, however worded → `--tag book-review`, beside user's other tags.
- R4 `--date` only when the user names a calendar day (never shifted across time zones); else current UTC day.
- R5 Writes only through `<new>`; never overwrites (exit 1 → another title asked).

## Mode

| Mode                      | Behavior                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------- |
| Planning (writes blocked) | P0–P1; plan = `### src/content/notes/<id>.mdx` with dry-run JSON; approved → P2–P4. |
| Normal                    | P0–P4.                                                                              |
| Non-interactive           | Title given → P1–P4; missing → halt, final reply names it.                          |

## Procedure

- P0 Missing title → asked (question tool, else numbered question, wait).
- P1 `<new> --title "<title>" [--date <YYYY-MM-DD>] [--tag <tag>]… [--body-file <path|->] --dry-run`; title, date, path shown only when something was missing | ambiguous.
- P2 `<new>` with the same arguments; non-zero exit → stop, reported.
- P3 `pnpm exec astro sync` validates frontmatter; failure → reported.
- P4 Final reply: `path`, `url`, every `next` line of the JSON. Then next-step question, `stop` last: `blog-proofreader` on the note | `blog-enhancer` on it | stop.

## Commands

| Command                                                                                      | Exit                                                                                                                                              |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<new> --title "<t>" [--date YYYY-MM-DD] [--tag <tag>]… [--body-file <path\|->] [--dry-run]` | 0 done (JSON `action` `plan` \| `created`, `title`, `date`, `tags`, `slug`, `path`, `url`, `next[]`) · 1 note exists \| body unreadable · 2 usage |

## IDs

`<id>` = `<YYYY-MM-DD>-<slug>`; slug = title lowercased, accents and apostrophes dropped, non-alphanumerics → `-`. Tags deduplicated, order kept.

## Layout

```
<skill-dir>/scripts/new.mjs            writes the draft, prints JSON
<skill-dir>/assets/note.mdx            draft template
<skill-dir>/assets/next-steps.md       `next` lines
src/content/notes/<id>.mdx
```

## Templates

`assets/note.mdx` (filled by `new.mjs`: `title` JSON-quoted, `date`, `tags`, `body`) · `assets/next-steps.md`.
