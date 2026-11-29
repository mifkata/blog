# Checks

One item per error. Default class per category below; R6 decides per item (obvious only with exactly one correct form). Minimal fix per R1.

## Categories

| Code  | Category                             | Flag                                                                                                                                                                                                                                                                | Default                                                            | Minimal fix                                                                                                                  |
| ----- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| SP    | spelling                             | misspellings, typos, doubled words, variant spelling against R8 (`colour` in a US post)                                                                                                                                                                             | obvious                                                            | correct spelling; names and products in their official form                                                                  |
| PU    | punctuation                          | missing comma after an introductory clause, missing or extra comma around non-restrictive clauses, space before a mark, doubled marks, missing end mark, unbalanced quotes or brackets, quote/dash/ellipsis/serial-comma against R8                                 | obvious                                                            | insert, remove or swap one mark                                                                                              |
| CAP   | capitalization                       | sentence starts, proper nouns, days and months, product casing (`GitHub`), heading case against R8                                                                                                                                                                  | obvious                                                            | change case only                                                                                                             |
| SVA   | subject–verb agreement               | verb number vs subject, also across clauses (`the cache, which we added, were`), `each/every … have`, `one of the … that`                                                                                                                                           | obvious when the subject is unambiguous                            | change the verb form                                                                                                         |
| PAA   | pronoun–antecedent agreement         | number or gender mismatch; pronoun with two possible antecedents                                                                                                                                                                                                    | judgment; two antecedents → fact question                          | change the pronoun · name the noun                                                                                           |
| FRAG  | sentence fragment                    | accidental fragments: stranded subordinate clause (`Because the cache failed.`), missing verb mid-thought                                                                                                                                                           | judgment                                                           | attach to the neighbour sentence · add the missing word                                                                      |
| RUN   | run-on, comma splice                 | independent clauses fused or joined by a comma alone                                                                                                                                                                                                                | judgment                                                           | period · semicolon · comma + the conjunction the meaning implies                                                             |
| MOD   | dangling or misplaced modifier       | opening phrase whose implied actor is not the subject (`Walking in, the servers were…`); `only`/`just`/`almost` on the wrong word; phrase attached to the wrong noun                                                                                                | judgment                                                           | add the actor · move the modifier; fewest words moved                                                                        |
| HOM   | homophones, confused words           | its/it's, your/you're, their/there/they're, then/than, affect/effect, lose/loose, lead/led, who's/whose, principle/principal, complement/compliment, discreet/discrete, i.e./e.g., fewer/less with count nouns, compose/comprise. Non-exhaustive — derive others.   | obvious when context fixes the meaning                             | swap the word                                                                                                                |
| PREP  | prepositions                         | wrong preposition for the idiom or verb: `consist from`, `depend of`, `based off of`, `capable to`, `interested for`, `in accordance to`, `discuss about`, `on the weekend` vs `at the weekend` per variant. Non-exhaustive — derive others.                        | obvious for fixed idioms                                           | swap or drop the preposition                                                                                                 |
| ART   | articles                             | missing, extra or wrong article: `a` vs `an` by sound (`an hour`, `a user`), `the` missing before a specific or already-mentioned noun, article before a general plural or uncountable noun, article with a bare product name                                       | obvious when only one form is correct (`a` vs `an`); else judgment | add, drop or swap one article                                                                                                |
| TENSE | tense consistency                    | shift inside a passage with no time change; wrong perfect (`I work here since 2019`); sequence of tenses in reported speech                                                                                                                                         | judgment unless the passage's tense is unambiguous                 | change the verb forms only                                                                                                   |
| WORD  | redundancy, wordiness (phrase level) | `in order to`, `due to the fact that`, `at this point in time`, `past history`, `end result`, `return back`, `revert back`, `each and every`, `very unique`, `the reason is because`, `whether or not` where `or not` adds nothing. Non-exhaustive — derive others. | judgment                                                           | cut the redundant words · shorter equivalent; never cut or merge sentences                                                   |
| FMT   | formatting                           | list items mixed in end punctuation or initial capital within one list, unbalanced `**`/`_`, double spaces, identifier-like text in prose without backticks while the post code-formats identifiers                                                                 | obvious for convention deviations; backticks → judgment            | change the marker, case or spacing only                                                                                      |
| TONE  | tone and voice consistency           | person shifts (I ↔ we ↔ you ↔ one) inside a passage; active ↔ passive switch inside one sentence that hides the actor; one phrase far off the post's own dominant register (corporate phrase in a casual post, slang in a formal one)                               | judgment                                                           | align the pronoun, the verb voice or the one phrase; baseline = the post's dominant register, never the editor's house voice |

## Do not flag (R3)

- Stylistic fragments: short punches, answers, noun beats (`Usually mine.`, `Friday. 5pm.`).
- Sentences opening with And, But, So, Or; split infinitives; sentence-final prepositions; contractions.
- Usage-divided forms: singular they, `data` singular, `different than` (US), `comprised of`, `none` + plural verb, collective noun + plural verb in a UK post.
- Deliberate repetition: rule of three, callbacks, running jokes.
- Informal register held consistently; slang, profanity and coined words used on purpose.
- Quoted material: quotations of people, error messages, log lines, UI labels, command output → verbatim even when wrong.
- Code-like text outside backticks: never spell-fixed; at most a FMT backtick question.
- Words and exceptions in the style sheet.

## Options per judgment category

| Code  | Candidate options (each scored per R14; the top-scored one is recommended)                                  |
| ----- | ----------------------------------------------------------------------------------------------------------- |
| RUN   | period + capital (long clauses) · semicolon (tightly linked) · comma + conjunction                          |
| FRAG  | join to the neighbour with comma, colon or dash · add the missing word                                      |
| MOD   | add the implied actor · move the modifier next to its word                                                  |
| PAA   | change the pronoun · replace it with the noun                                                               |
| ART   | `the` (specific, already mentioned) · `a`/`an` (one of many) · no article (general)                         |
| TENSE | align to the passage's dominant tense · align the other way (when no tense dominates)                       |
| WORD  | cut the redundant words · shorter equivalent                                                                |
| TONE  | align to the post's dominant register, person or voice · align the other way (when unclear which dominates) |
| FMT   | add backticks · keep plain                                                                                  |

## Conventions (R8)

Keys as printed by `scan`; values per key. Deviation from a resolved value → an obvious item of the key's category with `why: convention <key>=<value>`.

| Key          | Values                                                                              | Category |
| ------------ | ----------------------------------------------------------------------------------- | -------- |
| variant      | `US` · `UK` (English only)                                                          | SP       |
| serial-comma | `yes` · `no` (English only)                                                         | PU       |
| quotes       | `straight` · `curly` · `low-high` · `guillemets`                                    | PU       |
| apostrophe   | `straight` · `curly`                                                                | PU       |
| dash         | `em-spaced` · `em-closed` · `en-spaced` · `double-hyphen` · `spaced-hyphen`         | PU       |
| ellipsis     | `dots` · `char`                                                                     | PU       |
| heading-case | `sentence` · `title`                                                                | CAP      |
| list-end     | `period` · `none` (per list; mixed list → FMT item)                                 | FMT      |
| list-start   | `capital` · `lower`                                                                 | FMT      |
| approval     | `all` · `review` (`lang: any`; how a run is approved, R5: no style point, no items) | none     |

- Casing of terms: `scan` §casing. Sibling majority vs the term's official form → official form wins when verified on the vendor's site in this run; unverified conflict → convention question.
- Scan counts are heuristic (serial comma, heading case); confirm every hit by reading before it becomes an item.

## Language notes

- English: variant per R8. Collective nouns: US singular; UK either → not flagged in UK posts.
- Other languages: that language's normative grammar and punctuation (Bulgarian: comma before subordinate clauses with `че`, `който`, `защото`, `когато`; full and short definite article `-ът`/`-а` by syntactic role; quotes `„…“`). `variant` and `serial-comma` do not apply.
- Unsure whether a form is an error in the post's language → judgment item, not obvious.
