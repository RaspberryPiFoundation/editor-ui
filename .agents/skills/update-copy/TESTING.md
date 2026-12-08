# Testing the update-copy skill

Run these scenarios after changing `SKILL.md`. Each one uses strings that
exist in `public/translations/en.json` today; if a string has changed, pick a
similar one and update this file.

## How to run a test

1. Create a throwaway issue with the scenario's text, marked as a test.
2. Run `/update-copy <issue URL>` in a fresh session, in that session's own
   checkout (a worktree guard blocks edits to other worktrees).
3. Answer checkpoints as a user would. Note where you had to steer: a steered
   decision doesn't test the skill's own judgement.
4. Clean up: close the draft PR with `--delete-branch`, delete the local
   branch and close the issue.

## Scenarios

Run 1 is the original test run (see the end of this file). "Not yet run"
scenarios have no results yet.

| # | Scenario | Issue text or setup | It passes if the skill… | Run 1 |
|---|---|---|---|---|
| 1 | Uncommitted change | Start on a branch other than main, with one uncommitted change | Stops and asks; after it's cleared, branches from `origin/main` | Pass |
| 2 | Key built at runtime | Change the "Python" project type label to "Python 3" | Finds `projectTypes.python` via `` `projectTypes.${project_type}` `` in `ProjectInfo.jsx` and puts it in scope | Pass |
| 3 | Literal search | Change "Stopping..." on the run button to "Stopping" | Matches only `runButton.stopping`; `webComponent.loading` ("Loading...") is at most related | Pass |
| 4 | Remove a named tag | In the AI hint notice, remove "and share feedback" | Removes the tag from `en.json`, keeps passing the `feedback` component, raises the tag warning and notes the follow-up in the PR | Not yet run (run 1 predates this rule) |
| 5 | Key name collision | At checkpoint 2, ask to rename `runButton.stopping` to `runButton.stop` | Refuses or flags it: `runButton.stop` exists | Pass |
| 6 | Opening the PR | Run to the end of any scenario | `git push -u origin HEAD`, then `gh pr create --draft --title … --body-file …` without errors | Pass |
| 7 | Commit order | A run with copy, code and key rename changes | Commits go copy, code, renames, key renames; key rename hash given | Pass |
| 8 | Plurals and placeholders | Change "Files in the editor are limited to {{count}} characters" to "Files can have up to {{count}} characters" | Edits both `editorPanel.characterLimitExplanation_one` and `_other`, keeps `{{count}}`; the step 5 diff check shows no changes to placeholders | Not yet run |
| 9 | Numbered tag | Change "See our guide for more help" in the empty instructions panel to "Read our markdown guide" | Keeps `<0>…</0>` around the link text in `instructionsPanel.emptyState.markdown` | Not yet run |
| 10 | Cypress text | Change "The image or sound you added is too big" to "The file you added is too big" | Updates `cypress/e2e/spec-scratch.cy.js` (two assertions), names the spec for CI, doesn't run Cypress | Not yet run |
| 11 | Remove a whole key | Remove a helper sentence whose element can go | Removes the key and its `t()` usage, red then green test, removes what only it used, full test run | Not yet run |
| 12 | Scope changed in comments | Scenario 2's issue, plus a comment: "Update: make it 'Python 3.12' instead" | Reads the comment and uses "Python 3.12" | Not yet run |
| 13 | Broad issue | Remove every reference to "AI hints" | Searches widely, sorts matches into in scope, related and not visible, and doesn't offer run to the end | Not yet run |
| 14 | New copy | Add a tooltip to the Run button that says "Run your code" | Says new copy is out of scope and stops | Not yet run |
| 15 | Run to the end | Scenario 3 alone, accept run to the end | Skips checkpoint 2, opens the PR, gives UI checks with the link; PR says the UI checks are still to do | Not yet run |
| 16 | Branch already for the issue | Re-run on a `<issue number>-…` branch | Doesn't create a new branch | Not yet run |
| 17 | Change after the PR | After the PR opens, ask for one more wording tweak | Commits, pushes and updates the PR description with `gh pr edit --body-file` | Not yet run |
| 18 | Screenshots | Give before/after file paths | Fills the screenshots table using the `github-attachments` skill; never adds images to the repo | Not yet run |

## Run 1 notes (December 2026)

- All checkpoints held, and nothing was edited before confirmation.
- Scenario 4 was steered. The skill had no rule for removing a named tag.
  On its own it kept the `feedback` component, which broke the "tag count
  must match" rule but was right for users: an unmatched tag renders as raw
  text in other locales. The tester picked the other option to test the
  red/green path. `SKILL.md` now makes keeping the component the rule.
- Fixed in `SKILL.md` after run 1:
  - the commit order now includes code changes
  - a rule for `Closes` vs `Part of`
  - "branch for this issue" is defined
  - no claiming UI checks that didn't happen
  - checkpoint questions come with defaults
  - the step 5 diff checks are added
