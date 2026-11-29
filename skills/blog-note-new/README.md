# blog-note-new

An agent skill that starts a new unpublished MDX note that builds as is.

It writes `src/content/notes/<YYYY-MM-DD>-<slug>.mdx` with `draft: true` from your title, optional tags and body text.

## 📦 Requirements

- [Node.js](https://nodejs.org/en/download) 22+
- [Git](https://git-scm.com/downloads)
- [pnpm](https://pnpm.io/installation)

## 🔧 Installation

This is a local skill of the blog repository. Link it into the agent folders from the repository root:

1. Create the links:

   ```bash
   node .agents/skills/skill-author/scripts/local.mjs link blog-note-new
   ```

   If `.agents/skills/skill-author` is missing, use `.claude/skills/skill-author/scripts/local.mjs`.

2. Check that the links exist:

   ```bash
   ls -d .agents/skills/blog-note-new .claude/skills/blog-note-new
   ```

The links are not tracked by git; repeat step 1 in a fresh clone.

## 💻 Usage

Ask your agent to start a note, with a title or without:

```text
/blog-note-new <title>
```

The slash form is how Claude Code starts a skill; other runtimes start it by name.

Only a missing title is asked. Your body text is kept word for word, a note about a book gets the `book-review` tag, and the date is today (UTC) unless you name a day. The agent validates the note with `pnpm exec astro sync` and never overwrites an existing note. For a long-form post, use [`blog-post-new`](../blog-post-new/README.md). To continue, run [`blog-proofreader`](../blog-proofreader/README.md) or [`blog-enhancer`](../blog-enhancer/README.md) on the note.

Run the tests:

```bash
node --test skills/blog-note-new/tests/*.test.mjs
```

## 📄 License

Exclusive rights to Andriyan Ivanov; any use requires the author's prior written permission. See [`LICENSE`](LICENSE).
