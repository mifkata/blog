# blog-post-new

An agent skill that starts a new blog post as an unpublished MDX draft that builds as is.

It writes `src/content/blog/<YYYY>/<MM>/<slug>.mdx` with `draft: true` from your title and description, and uses the placeholder hero image.

## 📦 Requirements

- [Node.js](https://nodejs.org/en/download) 22+
- [Git](https://git-scm.com/downloads)
- [pnpm](https://pnpm.io/installation)

## 🔧 Installation

This is a local skill of the blog repository. Link it into the agent folders from the repository root:

1. Create the links:

   ```bash
   node .agents/skills/skill-author/scripts/local.mjs link blog-post-new
   ```

   If `.agents/skills/skill-author` is missing, use `.claude/skills/skill-author/scripts/local.mjs`.

2. Check that the links exist:

   ```bash
   ls -d .agents/skills/blog-post-new .claude/skills/blog-post-new
   ```

The links are not tracked by git; repeat step 1 in a fresh clone.

## 💻 Usage

Ask your agent to start a post, with a title or without:

```text
/blog-post-new <title>
```

The slash form is how Claude Code starts a skill; other runtimes start it by name.

The agent asks for a missing title and a one or two sentence description, shows the planned path for confirmation, creates the draft and validates it with `pnpm exec astro sync`. It never overwrites an existing post. For a note, use [`blog-note-new`](../blog-note-new/README.md). To continue, run [`blog-enhancer`](../blog-enhancer/README.md) and [`blog-proofreader`](../blog-proofreader/README.md) on the draft.

Run the tests:

```bash
node --test skills/blog-post-new/tests/*.test.mjs
```

## 📄 License

Exclusive rights to Andriyan Ivanov; any use requires the author's prior written permission. See [`LICENSE`](LICENSE).
