---
name: blog-post-new
description: Starts a new blog post as an unpublished MDX draft in src/content/blog that builds as is; use when asked to create, start or scaffold a blog post or article.
compatibility: Node.js 22+, git and pnpm.
metadata:
  arguments: "[title]"
license: "Exclusive rights to Andriyan Ivanov. All rights reserved; any use requires the author's prior written permission."
---

# blog-post-new

INPUT: user's title, description (args | answers) · repo root (`git rev-parse --show-toplevel`) · `src/assets/blog/placeholder.png`.
ARGS: `[title]`; missing title | description → asked (P0).
OUTPUT: `src/content/blog/<YYYY>/<MM>/<slug>.mdx`, `draft: true`, written only by `new.mjs` from `assets/post.mdx`.
CONSUMER: author · Astro build (`pnpm exec astro sync`) · `blog-enhancer`, `blog-proofreader` (later runs on the post).
STANCE: neutral scaffolder; author's words verbatim, nothing invented.
BOUNDARY: notes → `blog-note-new` · editing existing posts → author, `blog-enhancer`, `blog-proofreader` · hero image, synopsis, tags, series, publishing → author (`next` lines).

`<new>` = `node <skill-dir>/scripts/new.mjs` (any folder inside the repo).

## Rules

- R1 Title, description = user's words, trimmed only; never invented | rewritten.
- R2 Writes only through `<new>`; never overwrites (exit 1 → another title asked).
- R3 Hero = `@/assets/blog/placeholder.png` (missing file fails the build); never moved | deleted.
- R4 `--date <ISO date>` only when the user names one; else current UTC time.

## Mode

| Mode                      | Behavior                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| Planning (writes blocked) | P0–P1; plan = `### src/content/blog/<YYYY>/<MM>/<slug>.mdx` with dry-run JSON; approved → P2–P4. |
| Normal                    | P0–P4.                                                                                           |
| Non-interactive           | Title + description given → P1–P4 without confirmation; missing → halt, final reply names it.    |

## Procedure

- P0 Missing title (as shown on the post) | description (1–2 sentences for meta and cards) → asked in one round (question tool, else numbered questions, wait).
- P1 `<new> --title "<title>" --description "<description>" [--date <ISO date>] --dry-run`; title, description, slug, path shown; confirmation | corrections awaited.
- P2 `<new>` with confirmed values; non-zero exit → stop, reported.
- P3 `pnpm exec astro sync` validates frontmatter; failure → reported.
- P4 Final reply: `path`, `url`, every `next` line of the JSON. Then next-step question, `stop` last: write the post | `blog-enhancer` on it | stop.

## Commands

| Command                                                                   | Exit                                                                                                                                                 |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<new> --title "<t>" --description "<d>" [--date <ISO date>] [--dry-run]` | 0 done (JSON `action` `plan` \| `created`, `title`, `description`, `slug`, `path`, `url`, `next[]`) · 1 post exists \| placeholder missing · 2 usage |

## IDs

None; slug = title lowercased, accents and apostrophes dropped, non-alphanumerics → `-`.

## Layout

```
<skill-dir>/scripts/new.mjs            writes the draft, prints JSON
<skill-dir>/assets/post.mdx            draft template
<skill-dir>/assets/next-steps.md       `next` lines
src/content/blog/<YYYY>/<MM>/<slug>.mdx
```

## Templates

`assets/post.mdx` (filled by `new.mjs`: `title`, `description` JSON-quoted, `pubDate` minute precision) · `assets/next-steps.md`.
