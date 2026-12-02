# prompt-rail

A pane beside the transcript with one row per prompt you typed in the session, like
`──  3  fix the login redirect…`. Click a row to scroll the transcript back to that prompt, so you
can re-read its answer without scrolling through a long back-and-forth.

- Opens by itself: at session start on a terminal 144+ columns wide, otherwise with your first prompt.
- In the terminal the pane docks beside the transcript in fullscreen mode; in the normal layout it
  sits above the prompt box.
- Lists only prompts you typed: task notifications and slash-command echoes are left out.
- Closed by hand, it comes back with your next prompt.

## Keyboard

- **alt+p** at the prompt opens the rail and moves into it, on your newest prompt. This takes alt+p
  from Claude Code's model picker; `/model` still opens that.
- **↑ / ↓** (or Tab) walk the prompts, and the transcript scrolls to each one. **Enter** jumps too.
- **Esc** goes back to the prompt box.

The prompt box has to be empty to move into the rail.

## Install

```
/plugin install prompt-rail --marketplace Alim-Reza/claude-mods
```

No setup needed.
