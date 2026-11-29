---
id: EN-<hash>
status: proposed|applied|rejected|parked|withdrawn
kind: <kind>
element: <element-id>
post: <post path>
section: <heading>
anchor: after|before|inline|caption
anchor_line: <line at proposal time>
anchor_hash: <hash of the served block from `post`>
src: ["ref: <url>", "repo:<path>"]
verified: <YYYY-MM-DD>
code: docs+run|docs|n/a
new_text: none|lead-in
variants: [a, b]                  # [a] when single
variant: <picked: a|b>
scores: <rubric.mjs score output, one-line JSON | null>
pending: [<EQ ids>]
house_rules: [<HR ids applied>]
date: <YYYY-MM-DD>
answer: "<verbatim user answer>"
---

## Serves

L<a>–<b> · <gain> · <one line>

## Insert a

```mdx
<final text; inline links: `now:` and `new:` lines>
```

## Insert b

```mdx
<final text without the source link>
```

## Evidence

- <url> (fetched <date>): "<quote ≤25 words>" | <what the page shows>
- run: `<command>` → exit <n>; <≤5 output lines>
