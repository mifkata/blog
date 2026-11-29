# research

Finding, verifying enhancements per section, P6–P7. Kinds, gains, R5–R12 in SKILL.md.

## Lenses

Per in-scope section top→bottom; finding → proposal only if it passes R5–R9.

| Lens                    | Look for                                                                                             | Kinds                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Entities                | tools, libraries, services, specs, commands, people, organizations in prose; `post` § unlinked terms | `link` first mention; `card` when a section is about it and siblings card such                   |
| Version drift           | tools, APIs whose behavior the target shows; releases after its date (and `updatedDate`)             | `warning` (breaking, rename, deprecation, removed flag), `note` (new option changing the advice) |
| Gotchas                 | issues, FAQ, troubleshooting for recommended commands, setups                                        | `warning`, `tip`                                                                                 |
| Procedures without code | prose describing a command, config, snippet the reader must reconstruct                              | `code`                                                                                           |
| Code present            | file named above an uncaptioned block; platform-specific commands                                    | `caption`, `note`                                                                                |
| Assumptions             | assumed concepts, prerequisites; own posts explaining them                                           | `internal`, `note`                                                                               |
| Claims                  | numbers, benchmarks, quotes, "X supports Y" unsourced                                                | `link`; contradicted → `upstream: author` (R10)                                                  |
| Discussions             | maintainer answers, benchmarks, demos with substance                                                 | `embed`, `card`                                                                                  |

Non-exhaustive — derive others. Nothing worth adding → coverage line, never filler.

## Sources

- Ladder, highest supporting rung: 1 official docs, spec, repository, changelog, release notes · 2 maintainer posts, issues, discussions, RFCs · 3 reputable publications, talks, papers · 4 individual posts with primary data.
- Never: content farms, AI listicles, affiliate | paywalled pages, shorteners, search result pages, mirrors when original exists.
- Deep links (anchors) over homepages; stable URLs (versioned docs, release pages, permalinks).
- Search: runtime tool; none → `S search <query>`. Fetch: runtime tool; none → `curl -sL --max-time 20 <url>`.
- Evidence: URL, fetch date, quote ≤25 words | what the page shows.

## Version drift

- GitHub: `gh release list -R <owner/repo> --exclude-pre-releases --limit 20 --json tagName,publishedAt` → releases after target's dates; `gh release view <tag> -R <owner/repo> --json body`. No gh → `https://github.com/<owner>/<repo>/releases`.
- npm: `https://registry.npmjs.org/<package>` (`time`, `dist-tags`); npmjs.com blocks bots.
- Only changes affecting what the target shows | recommends. Form `Since <version> (<month year>), …`, release notes cited.

## Links

- `S links <url>…` → `status url → final · type · "title"`. 2xx + title | content matching claim → ok, final URL used.
- Redirect to another page (login, homepage, search) → not proposed.
- 403 | 429 | 503 challenge ("Just a moment...") → runtime fetch | provider API (npm registry, `gh api`); still unconfirmed → not proposed.
- Existing external links: `links` on all; failures → gaps, never fixed.
- Own posts: URL form per `syntax-link`; published per `posts`.

## Code

- Truth: official docs for today's version | version the target pins; mismatch → question. Platform: named | shared by siblings, else question.
- Shape per `code` pattern; placeholders `<like-this>`; no prompt characters; no output mixed into commands.

### Safe run

- `mktemp -d` outside repo; run inside; deleted after.
- Allowed: `--help`, `--version`, dry-run flags; installed tools reading | writing only the temp dir; snippets in installed interpreters without network | with public GETs only.
- Never: installers (brew, apt, `npm i -g`, pip, `curl | sh`), sudo, global | home config, credentials, push, publish, deploy, deletes outside temp dir, containers, long-running servers.
- Not runnable → `code: docs`. Ran → command, exit code, ≤5 output lines in Evidence.
