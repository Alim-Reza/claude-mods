# Roadmap

Next features, roughly in order. Mostly for [pr-pilot](mods/pr-pilot).

## pr-pilot

### Side icon bar (VS Code style)
A narrow column of icons on the left of the pane to switch between the mod's sections instead of
stacking buttons on top: `⇄` PR list, `✎` prompt editor, `◆` Jira, `✓` QA handoff. Colored, with the
current one highlighted. (Claude Code's own pane tab row can't be moved by a mod; this lives inside
the pane.)

### Jira status button
- Read the ticket key from the branch (`ABC-123`), else the PR title; ask once if neither has one.
- Show the ticket's current status and the transitions Jira allows from it; pick one to move it.
- Needs its own Jira access from the mod: Jira REST API with an API token (stored outside the repo,
  e.g. `~/.config/pr-pilot/jira.json` or a secret `userConfig` field), or Atlassian's `acli`.

### QA handoff file
- One click runs `claude -p` in the background with the PR diff, description and Jira ticket, plus an
  editable template (like the review prompt).
- Writes a Markdown file: what changed, where to test, step-by-step test cases, edge cases, flags /
  config / migrations needed. Saved to e.g. `~/qa-handoffs/<KEY>.md`, with Copy and Open buttons.
- Later: post it to the Jira ticket as a comment.

### More PR actions and badges
- CI status badge (pass / fail / running) and merge-conflict marker per PR.
- **Address review comments**: open Claude with only the unresolved threads loaded.
- **Fix CI**: open Claude with the failed job's logs.
- **Rebase onto main** with a conflict check.
- Stale-PR warning (no activity in N days) with a "nudge reviewers" action.
- Standup summary across all open PRs, ready to paste into Slack.
- Optional: start each PR session in its own git worktree, created on demand.

### Notifications outside Claude Code
The hourly unresolved-comments check only runs while a Claude Code session is open. A small systemd
user timer could send a desktop notification (`notify-send`) even when it's closed.

### Ghostty
Switch from the D-Bus `new-tab` + queued-command wrapper to a native "new tab with command" action once
Ghostty ships scripting/IPC on Linux, dropping the `command =` line from the Ghostty config.

## Repo
- An icon for each mod (`.claude-plugin/icon.png`).
- A `*.test.tsx` for pr-pilot run with `claude plugin test`.
