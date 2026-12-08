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

- **Tag changes:** other locales keep the old `Trans` tags until Crowdin
  syncs. Say which components stay passed for them (step 4) and that a
  follow-up should drop them after the sync.

Ask your questions as one numbered list with your recommended answer for
each, so the user can reply "defaults".

For simple changes, offer to **run to the end**: steps 4, 5 and 8 with no
renames and no checkpoint 2, then give the UI checks (step 6) with the PR
link. Still stop if a check fails or step 4 says to ask.

Once confirmed, give the UI location (as in step 6) and ask whether the user
wants "before" screenshots (desktop and mobile). If so, wait until they say
they're done: the dev server hot-reloads, so the old copy disappears as soon
as `en.json` changes.

## 4. Make the change

- Work in the current checkout; don't edit files in other worktrees.
- Check the current branch first. A branch is for this issue if its name
  starts with `<issue number>-`. If it isn't, stop if the working tree isn't
  clean, then `git fetch origin` and
  `git switch -c <issue number>-<short-slug> origin/main` before editing.
- Edit only `public/translations/en.json`; Crowdin overwrites other locales.
- Keep `{{placeholders}}`, `_one`/`_other` suffixes and `Trans` tags, both
  numbered (`<0>…</0>`) and named (`<learnMore>…</learnMore>`). Every tag in
  the string needs a matching key in the `Trans` `components`: an unmatched
  tag renders as literal text (users see `<feedback>commentaires</feedback>`),
  while an unused component is ignored.
- **Removing a tag:** other locales still have it until Crowdin syncs, so
  remove it from `en.json` but keep passing its component (and what it uses,
  such as URL constants). English ignores it; other locales keep a working
  link. Tell the user and note the follow-up in the PR. Don't rename a tag:
  other locales would show the old one as raw text.
- **Removing a key needs a code change**, or the page shows the raw key.
  Remove or adjust the `t()` usage (use optional props where they exist) and
  tell the user.
- If an element would be left empty or broken, or needs restructuring, ask.
- Remove what only the removed element used (URL constants, imports, SCSS);
  grep to confirm. Components kept for other locales stay.
- When code changes (a key removed, `Trans` `components` changed, an element
  removed or restructured), go red then green: add or adjust a test, run it
  and confirm it fails, then make it pass. Show the failing output in your
  report. A plain rewording needs no new unit test, because unit tests assert
  on keys. Either way, rename test titles that mention the old wording.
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

Then check the diff against the plan:

```bash
git diff --name-only origin/main -- public/translations   # en.json only
git grep -n -i -F "<old text>" -- cypress                 # nothing left
git grep -n "<removed key>" -- src cypress                # nothing left
```

List keys whose placeholders or tags changed, or that were added or removed:

```bash
git show origin/main:public/translations/en.json | python3 -c "
import json, re, sys
def flat(o, p=''):
    for k, v in o.items():
        yield from flat(v, p + k + '.') if isinstance(v, dict) else [(p + k, v)]
old = dict(flat(json.load(sys.stdin)))
new = dict(flat(json.load(open('public/translations/en.json'))))
marks = lambda s: sorted(re.findall(r'{{\s*\w+\s*}}|</?\w+\s*/?>', s))
for k in sorted(old.keys() | new.keys()):
    if k not in new: print('removed:', k)
    elif k not in old: print('added:', k)
    elif marks(old[k]) != marks(new[k]): print('changed:', k, marks(old[k]), '->', marks(new[k]))
"
```

Every line must be in the confirmed plan. For each key with tags, the tag
names must match the keys of its `Trans` `components`, apart from components
kept for removed tags. Compare the whole diff with the checkpoint 1 table and
flag anything that wasn't agreed.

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
  in this order, so each can be reverted:
  1. copy: `en.json`, test titles, Cypress text
  2. code: components, tests, removed constants or styles
  3. renames: components, files, classes, ids
  4. key renames

  Skip kinds with no changes. Before pushing, check
  `git log --stat origin/main..HEAD` matches. Give the key rename commit hash
  for `git revert`.
- PR description:
  - `Closes owner/repo#number` if the PR does everything the issue asks,
    otherwise `Part of owner/repo#number`
  - where the change shows, only `en.json` edited (Crowdin does the rest),
    any renames, references left out on purpose
  - components kept for other locales, and the follow-up to drop them
  - if the user hasn't confirmed the UI checks (e.g. when running to the
    end), say they're still to do and list them; never claim the UI was
    checked
- Offer a `## Screenshots` before/after table (desktop and mobile rows);
  Macroscope needs screenshots to approve. Fill it with the
  `github-attachments` skill if the user gives file paths, or leave the cells
  empty (the default when running to the end).
- Write the description to a temp file and pass it with `--body-file` (to
  `gh pr create`, or `gh pr edit` for later updates).
- If changes come after the PR is opened, commit, push and update the
  description.
