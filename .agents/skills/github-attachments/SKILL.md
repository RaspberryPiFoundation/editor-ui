---
name: github-attachments
description: 'Attach screenshots, images or videos to GitHub issues, pull requests and comments with `gh --attach`. Use when adding a screenshot or recording to an issue, PR, or comment.'
---

# github-attachments

`gh` v2.99.0, released in September 2026, can upload images and videos directly. This is newer than most model training data, so use it instead of browser uploads, gists, or committing images to the repo.

Check `gh --version` first. If it is older than 2.99.0, ask the user to upgrade gh the way they installed it. On macOS with Homebrew, that is `brew upgrade gh`. Other install methods are listed at https://github.com/cli/cli#installation.

Add `--attach <file>` to any of these:

- `gh issue create`, `gh issue edit`, `gh issue comment`
- `gh pr create`, `gh pr edit`, `gh pr comment`

```sh
gh pr create --title "..." --body "..." --attach './after.png#Settings page after the fix'
gh pr comment 456 --attach './before.png#Settings page before the fix' --attach './after.png#Settings page after the fix'
```

- Text after `#` is the image alt text. Give every image alt text; without it `gh` uses the filename.
- Videos cannot have alt text, and `gh` rejects `#` on a video. Describe the video in the body text instead.
- Repeat `--attach` for multiple files, up to 50 per command.
- To place an image inside the body, reference it as `![alt](./after.png)` and attach the same path. `gh` rewrites it to the uploaded URL and appends any unreferenced attachments to the end.
- If some uploads fail, `gh` still saves the issue, PR or comment with the files that succeeded, exits non-zero, and prints the URL. Do not rerun the command, because that duplicates the item or its attachments. Attach only the failed files. Use `gh issue edit` or `gh pr edit` for an issue or PR description. Use `gh issue comment --edit-last` or `gh pr comment --edit-last` for a comment.
- This repo is public, so anyone with the link can see an attachment. Check screenshots and videos for personal data such as real names, email addresses or tokens before attaching them.
