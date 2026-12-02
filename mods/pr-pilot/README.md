# PR Pilot

A Claude Code mod that keeps your open GitHub pull requests in a pane beside the chat. Each PR has a
**Review & plan** button that opens a new Ghostty tab, `cd`s into that PR's folder and starts
`claude` with a prompt that checks out the branch, reads the reviews and plans the fixes. You can view,
edit and save that prompt from the pane.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install pr-pilot --marketplace Alim-Reza/claude-mods
```

## Requirements

- [`gh`](https://cli.github.com/) signed in (`gh auth login`). For orgs with SAML SSO, authorize the token for the org once.
- Ghostty on Linux (GTK build), and `gdbus`.

## Ghostty setup (one time)

Ghostty can open a tab from outside (over D-Bus), but can't be told what to run in it. So new tabs start
through a small wrapper that runs a command queued by this mod, then hands over to your normal shell.

```sh
cp scripts/ghostty-tab ~/.local/bin/ && chmod +x ~/.local/bin/ghostty-tab
```

Then add to `~/.config/ghostty/config` (or `config.ghostty`):

```
command = /home/<you>/.local/bin/ghostty-tab
shell-integration = bash
```

Tabs you open yourself behave as before; a queued command is only picked up for 15 seconds.

## Use

- The pane opens when a session starts; `/prs` reopens it and refreshes.
- **alt+r** at the prompt opens the pane and moves into it, on the first PR's **Review & plan**: arrows / Tab walk the buttons, Enter presses, Esc goes back to the prompt box (which has to be empty to move in).
- **Review & plan** opens the PR in a new tab of your oldest Ghostty window, titled with the branch name.
- Each PR shows its review decision, unresolved review threads, and how many of those are unreplied (someone other than you commented last); every `unresolved_alert_minutes` (default 60, 0 turns it off) a toast lists the PRs that still have some.
- **Edit prompt** opens the template editor. Variables: `{{repo}}`, `{{repo_name}}`, `{{number}}`,
  `{{title}}`, `{{branch}}`, `{{url}}`, `{{jira}}`, `{{cwd}}`.

## Config

`~/.config/pr-pilot/config.json` is created on first run:

```json
{
  "prs": { "org": "my-org", "repos": [], "exclude_repos": [], "include_drafts": true },
  "repo_paths": { "my-org/web-app": "~/code/web-app" },
  "default_base_dir": "~/devroot",
  "refresh_minutes": 5,
  "unresolved_alert_minutes": 60,
  "claude_args": ["--permission-mode", "plan"],
  "ghostty_window": 1
}
```

- No `org` or `repos`: every open PR you authored. `repos` wins over `org`.
- Folder for a PR: `repo_paths[repo]`, else `<default_base_dir>/<repo>-<JIRA-KEY>` (a per-ticket worktree), else `<default_base_dir>/<repo>`, else `default_base_dir`.
- `ghostty_window`: fixed window number to open tabs in (see `gdbus introspect --session --dest com.mitchellh.ghostty --object-path /com/mitchellh/ghostty --recurse`).

Your edited prompt is saved to `~/.config/pr-pilot/prompts/review.md`; **Reset to default** reloads the shipped one.
