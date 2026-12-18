# CLAUDE.md

All project instructions live in [AGENTS.md](AGENTS.md). Read it first; this file only points there and repeats the clean-code checklist so every session sees it.

## Clean-code checklist

Use the `martin-clean-code` skill (`.claude/skills/clean-code-skill/`) when you write, refactor or review code.

1. Names say what a thing is or does; no abbreviations a newcomer has to decode.
2. A function does one thing at one level of abstraction; split it when it passes 60 lines.
3. A module stays under 500 lines and owns one responsibility.
4. Every module opens with a short header note saying what it does.
5. Comments explain why, never what; delete a comment the code can say itself.
6. No duplication: extract the shared rule or data once, then reuse it.
7. No dead code: remove unused exports, files and commented-out code (git remembers).
8. No silent catches: name the failure (`softFailure`) or let it throw.
9. Rules live in canonical JSON plus generic engine resolvers; never branch on a card or fighter ID or name.
10. Refactors preserve behaviour: equivalence digests stay byte-identical and tests stay green.
11. Leave each file cleaner than you found it, and keep `npm run health` from rising (re-record it only downward).
