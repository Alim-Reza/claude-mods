# claude-mods

My mods for [Claude Code](https://claude.com/claude-code): plugins that change Claude Code's own interface
(panes, buttons, toasts) using its function-hooks API.

This repository is also a plugin marketplace, so each mod installs with one line.

## Mods

| Mod | What it does |
| --- | --- |
| [pr-pilot](mods/pr-pilot) | A pane listing your open GitHub pull requests: branch, review state (● red / green / yellow), unresolved review threads, age. **Review & plan** opens a new Ghostty tab titled with the branch, in that PR's folder, running `claude` with an editable prompt that checks out the branch, reads the reviews and plans the fixes. Hourly toast for PRs with unresolved comments. |
| [prompt-rail](mods/prompt-rail) | A pane with one numbered row per prompt you typed in the session; click one to scroll the transcript back to that prompt. Opens by itself, no setup. |

See [ROADMAP.md](ROADMAP.md) for what's coming next.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install pr-pilot --marketplace Alim-Reza/claude-mods
/plugin install prompt-rail --marketplace Alim-Reza/claude-mods
```

Answer `y` to add the marketplace, then pick a scope (user scope = every session).

From a shell:

```sh
claude plugin install pr-pilot --marketplace Alim-Reza/claude-mods
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**,
**Add marketplace** with `Alim-Reza/claude-mods`, then **Add plugin**.

Each mod's own README lists its one-time setup (pr-pilot needs `gh` signed in and a two-line Ghostty config).

## Developing

Working on a mod from a local clone:

```sh
claude plugin marketplace add ~/path/to/claude-mods
claude plugin install pr-pilot@claude-mods
```

A marketplace added from a folder is read from that folder, so after editing a mod run `/reload-plugins`
in a session to pick up the change. `claude plugin validate mods/<mod>` checks a mod before committing.

## Layout

```
.claude-plugin/marketplace.json   lists the mods
mods/<mod>/.claude-plugin/plugin.json
mods/<mod>/hooks/register.tsx     the mod's code
mods/<mod>/types/index.d.ts       its state contract
mods/<mod>/README.md              what it does and its setup
```

## License

MIT
