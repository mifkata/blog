# blog-enhancer

An agent skill that proposes insert-only additions to an existing blog post or note and applies only the ones you pick.

It adds callouts (tips, warnings, notes), checked code samples, links to sources and to your own posts, link cards and embeds, without changing a word you wrote. It works on posts in `src/content/blog/` and notes in `src/content/notes/`.

## 📦 Requirements

- [Node.js](https://nodejs.org/en/download) 22+
- Network access, for research and link checks
- [GitHub CLI](https://cli.github.com/), optional: release history for tools a post mentions; without it the agent reads the releases page

## 🔧 Installation

This is a local skill of the blog repository. Link it into the agent folders from the repository root:

1. Create the links:

   ```bash
   node .agents/skills/skill-author/scripts/local.mjs link blog-enhancer
   ```

   If `.agents/skills/skill-author` is missing, use `.claude/skills/skill-author/scripts/local.mjs`.

2. Check that the links exist:

   ```bash
   ls -d .agents/skills/blog-enhancer .claude/skills/blog-enhancer
   ```

The links are not tracked by git; repeat step 1 in a fresh clone.

## 💻 Usage

Ask your agent to enhance a post or note by slug or path, or name no target and pick from candidates:

```text
/blog-enhancer <slug>
```

The slash form is how Claude Code starts a skill; other runtimes start it by name.

The agent proposes additions one section at a time, each with the exact text and its source; you pick which to apply. It sets `updatedDate` on published posts. Run it before [`blog-proofreader`](../blog-proofreader/README.md) so the added text is proofread too.

| Argument            | Effect                                                               |
| ------------------- | -------------------------------------------------------------------- |
| `kinds:<kind,…>`    | Only these kinds of additions.                                       |
| `section:<heading>` | Only this section.                                                   |
| `limit:<n>`         | At most `n` proposals per target; the rest are kept for a later run. |
| `catalog`           | Only refresh the catalog of blog elements.                           |

Records stay in `docs/blog-enhancer/`, which is gitignored. To run the helper script by hand, use `node skills/blog-enhancer/scripts/enhance.mjs` with `posts` or `elements` and one or more content folders:

```bash
node skills/blog-enhancer/scripts/enhance.mjs posts src/content/blog src/content/notes
```

Run the tests:

```bash
node --test skills/blog-enhancer/tests/*.test.mjs
```

## 📄 License

Exclusive rights to Andriyan Ivanov; any use requires the author's prior written permission. See [`LICENSE`](LICENSE).
