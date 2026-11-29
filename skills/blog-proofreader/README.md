# blog-proofreader

An agent skill that corrects spelling, grammar and punctuation in an existing blog post or note with the smallest possible edits.

It keeps your wording and changes only what is wrong. It works on posts in `src/content/blog/` and notes in `src/content/notes/`; name an `.astro` page or component by path and it proofreads that file's reader-facing text too, leaving code untouched.

## 📦 Requirements

- [Node.js](https://nodejs.org/en/download) 22+

## 🔧 Installation

This is a local skill of the blog repository. Link it into the agent folders from the repository root:

1. Create the links:

   ```bash
   node .agents/skills/skill-author/scripts/local.mjs link blog-proofreader
   ```

   If `.agents/skills/skill-author` is missing, use `.claude/skills/skill-author/scripts/local.mjs`.

2. Check that the links exist:

   ```bash
   ls -d .agents/skills/blog-proofreader .claude/skills/blog-proofreader
   ```

The links are not tracked by git; repeat step 1 in a fresh clone.

## 💻 Usage

Call it by slug or path, or name no target and pick from candidates:

```text
/blog-proofreader <slug>
```

The slash form is how Claude Code starts a skill; other runtimes start it by name.

One approval covers the whole run: the agent applies every fix with its top-scored option and you review the result in the git diff. Choose `review` at the start to go through batches and questions instead. Fixes with more than one correct form are asked one by one. Code, links, imports, tags and non-text frontmatter are never changed; a final check against a copy taken at the start confirms it.

Controls you can send at any point: `skip`, `skip <category>`, `back`, `queue`, `stop`.

With your consent, the skill keeps your style choices in `docs/blog-proofreader/style-sheet.json` and logs decisions in `docs/blog-proofreader/decisions.md`. Both are gitignored, and [`blog-enhancer`](../blog-enhancer/README.md) reads the style sheet.

To run the helper script by hand:

```bash
node skills/blog-proofreader/scripts/proofscan.mjs scan src/content/blog/<slug>.mdx --blog-dir src/content/blog
```

Run the tests:

```bash
node --test skills/blog-proofreader/tests/*.test.mjs
```

## 📄 License

Exclusive rights to Andriyan Ivanov; any use requires the author's prior written permission. See [`LICENSE`](LICENSE).
