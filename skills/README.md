# blog-skills

Local agent skills of this blog repository for creating, enhancing and proofreading blog posts and notes: [`blog-post-new`](blog-post-new/README.md), [`blog-note-new`](blog-note-new/README.md), [`blog-enhancer`](blog-enhancer/README.md) and [`blog-proofreader`](blog-proofreader/README.md).

Each skill is tracked in `skills/<name>/` and linked into `.agents/skills/<name>` and `.claude/skills/<name>`. They are not published.

## 📦 Requirements

- [Node.js](https://nodejs.org/en/download) 22+
- [Git](https://git-scm.com/downloads) and [pnpm](https://pnpm.io/installation), for `blog-post-new` and `blog-note-new`
- An [Agent Skills](https://agentskills.io) runtime, for example [Claude Code](https://code.claude.com/docs/en/setup) or [Codex](https://github.com/openai/codex)

## 🔧 Installation

Run from the repository root.

1. Link all skills:

   ```bash
   node .agents/skills/skill-author/scripts/local.mjs link blog-post-new blog-note-new blog-enhancer blog-proofreader
   ```

   If `.agents/skills/skill-author` is missing, use `.claude/skills/skill-author/scripts/local.mjs`. To link one skill, name only it.

2. Check that the links exist:

   ```bash
   ls -d .agents/skills/blog-* .claude/skills/blog-*
   ```

The links are not tracked by git; repeat step 1 in a fresh clone.

## 📄 License

Exclusive rights to Andriyan Ivanov; any use requires the author's prior written permission. See [`LICENSE`](LICENSE).
