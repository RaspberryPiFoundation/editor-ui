---
name: update-copy
description: Change or remove existing user-facing copy in editor-ui, starting from a GitHub issue. Use when asked to update, reword, replace or remove UI text, translation strings or en.json copy from an issue. Not for adding new copy.
argument-hint: <github issue URL>
---

# Update copy from a GitHub issue

Input: a GitHub issue URL. Adding new copy is out of scope: say so and leave
it for a human. Stop at the checkpoints and wait for the user.

## 1. Read the issue

```bash
gh issue view <issue URL> --json title,body,comments
```

Use `--json` (plain output can be empty). Read the comments; scope often
changes there. List each change: action (change / remove), current text, new
text, where it appears. Broad issues ("remove all beta references") need a
search.

## 2. Find every match

Use `git grep` and quote globs (zsh breaks unquoted ones).

```bash
git grep -n -i -F "<term>" -- public/translations/en.json
git grep -n -i -F "<term>" -- src cypress ':!*.snap'
```

For each en.json key, find its usages (`git grep -n "<key>"`). Some keys are
built at runtime (e.g. `` t(`projectTypes.${project_type}`) ``), so also grep
each parent prefix (`git grep -n "projectTypes\."`). A key is unused only if
no literal or template literal can produce it. Unit tests assert on keys
(i18n is mocked); Cypress specs assert on English text.

Sort matches into:

- **In scope:** clearly what the issue means.
- **Related but different:** same word, different feature.
- **Not visible:** unused keys, or behind an attribute or flag hosts don't set.
- **Code names only:** component, file, class or key names. Not part of the
  copy change (see step 7).

Check neighbours: text to remove may share a string with copy or a link that
should stay.

## 3. Checkpoint 1: confirm the plan

Show a table per key: old text, new text or removed, usages, affected tests.
List related and not-visible matches separately and ask whether to include
them. Don't edit until confirmed. Also raise:

- **Tag count changes:** other locales keep the old `Trans` tags until Crowdin
  syncs, so they may show old wording without its link.

For simple changes, offer to **run to the end**: steps 4, 5 and 8 with no
renames and no checkpoint 2, then give the UI checks (step 6) with the PR
link. Still stop if a check fails or step 4 says to ask.

Once confirmed, give the UI location (as in step 6) and ask whether the user
wants "before" screenshots (desktop and mobile). If so, wait until they say
they're done: the dev server hot-reloads, so the old copy disappears as soon
as `en.json` changes.

## 4. Make the change

- Check the current branch first. If it isn't already for this issue, stop if
  the working tree isn't clean, then `git fetch origin` and
  `git switch -c <issue number>-<short-slug> origin/main` before editing.
- Edit only `public/translations/en.json`; Crowdin overwrites other locales.
- Keep `{{placeholders}}`, `_one`/`_other` suffixes and `<0>…</0>` tags; tag
  count must match the `Trans` `components`.
- **Removing a key needs a code change**, or the page shows the raw key.
  Remove or adjust the `t()` usage (use optional props where they exist) and
  tell the user.
- If an element would be left empty or broken, or needs restructuring, ask.
- Remove what only the removed element used (URL constants, imports, SCSS);
  grep to confirm.
- When code changes (a key removed, `Trans` tags changed, an element removed
  or restructured), go red then green: add or adjust a test, run it and
  confirm it fails, then make it pass. A plain rewording needs no new unit
  test, because unit tests assert on keys. Either way, rename test titles that
  mention the old wording.
- The global `react-i18next` mock (`src/utils/setupTests.vitest.js`) drops
  `Trans` `components`. To test links, add a local `vi.mock` like the one in
  `src/components/Editor/AiErrorMessage/AiErrorMessage.test.jsx`.
- Update Cypress specs that match the old English text.

## 5. Check

```bash
yarn eslint --fix <edited js/jsx files>   # sed edits often break Prettier
CI=true yarn test <affected test files>
yarn lint
python3 -c "import json, sys; json.load(open('public/translations/en.json'), object_pairs_hook=lambda p: dict(p) if len(p) == len(dict(p)) else sys.exit('duplicate key'))"
```

Add `yarn stylelint` if SCSS changed. If code changed, or when running to
the end, also run the full suite (`CI=true yarn test --run`). Don't run Cypress
unless asked; name changed specs so they can be checked in CI.

## 6. Checkpoint 2: what to check in the UI

The user runs the dev server. For each changed string give:

- a URL on editor-standalone (`http://localhost:3012/en/`, running the local
  editor-ui), e.g. `/en/projects/blank-python-starter` to open a project
- the state that shows it (an error, a sidebar panel, a setting)
- where to look and any layout risk (much longer text, an empty gap)

Wait for the user to confirm, and remind them that this is the time for
"after" screenshots (desktop and mobile). Never copy screenshots into the
repo.

If step 2 found code names that would no longer match the copy, list them
and offer renames (step 7). Note the Crowdin cost for translation keys.

## 7. Renames (only if the user agrees)

- **Components, files, classes, ids:** `git mv`; grep all uses (styles,
  analytics, tests) and check new names are free. Ask the user to recheck the
  UI.
- **Translation keys:** Crowdin treats a renamed key as new, so other locales
  fall back to English until retranslated. Check the new key path doesn't
  already exist. Rename in `en.json` and code only,
  and fix tests that check the old key is absent (they'd pass regardless).
- Re-run the step 5 checks.

## 8. Commit and draft PR (when asked, or when running to the end)

- From the step 4 branch, `git push -u origin HEAD`, then
  `gh pr create --draft --title "<title>" --body-file <file>`.
- Commits: short subject plus a line on why. One commit per kind of change,
  copy first, then rename, then key rename, so each can be reverted. Give the
  key rename commit hash for `git revert`.
- PR description: link `owner/repo#number`, where the change shows, only
  `en.json` edited (Crowdin does the rest), any renames, references left out
  on purpose.
- Offer a `## Screenshots` before/after table (desktop and mobile rows);
  Macroscope needs screenshots to approve. Fill it with the
  `github-attachments` skill if the user gives file paths, or leave the cells
  empty (the default when running to the end).
- Write the description to a temp file and pass it with `--body-file` (to
  `gh pr create`, or `gh pr edit` for later updates).
- If changes come after the PR is opened, commit, push and update the
  description.
