import { atom, read, update } from 'claude-code'
import type { EngineInterface as Engine, Register, SessionMessage } from 'claude-code'

import type { PromptMark } from '../types'

const PANE = 'prompt-rail'
const prompts = atom({ plugin: 'prompt-rail', key: 'prompts' } as const, [], {
  shape: 'prompts-1',
})

// A typed prompt: a user message with text and no tool results, and not one
// of the engine's wrapped messages (task notifications, slash-command echoes).
function isPersonPrompt(m: SessionMessage): boolean {
  return (
    m.role === 'user' &&
    m.uuid !== undefined &&
    (m.toolResults === undefined || m.toolResults.length === 0) &&
    m.text.trim() !== '' &&
    !m.text.trimStart().startsWith('<')
  )
}

function openRail($: Engine, focus = false) {
  return $.ui.open(
    focus
      ? { id: PANE, title: 'Prompts', columns: 28, focus: true }
      : { id: PANE, title: 'Prompts', columns: 28 },
  )
}

function jumpTo($: Engine, id: string) {
  return $.ui.scroll({ to: { requestId: id }, block: 'start' })
}

async function refresh($: Engine, last: number) {
  const found = await $.session.messages({ last })
  if ('deny' in found) return
  const fresh: PromptMark[] = found.filter(isPersonPrompt).map((m: SessionMessage) => ({
    id: m.uuid as string,
    text: m.text.replace(/\s+/g, ' ').trim().slice(0, 80),
  }))
  if (fresh.length === 0) return
  await update($, prompts, list => {
    const seen = new Set(list.map(p => p.id))
    const added = fresh.filter(p => !seen.has(p.id))
    return added.length === 0 ? list : [...list, ...added].slice(-500)
  })
}

export const register: Register = on => {
  // Shown by default: on a wide terminal (144+ columns) right away; on any
  // width from the first prompt, since an open made while answering the
  // person's prompt is placed whatever the width.
  on('session.start', async ($, e, next) => {
    await refresh($, 4096)
    void openRail($).catch(() => undefined)

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    void openRail($).catch(() => undefined)
    const result = await next(e)
    void refresh($, 50).catch(() => undefined)

    return result
  })

  // alt+p at the prompt (taking it from Claude Code's model picker; /model
  // still opens that): show the rail, give it the keys and put the
  // ring on the newest prompt. Arrows then walk the rows (the transcript
  // follows), Enter jumps too, and Esc hands the keys back to the prompt.
  on('ui.key', { component: 'Prompt' }, async ($, e, next) => {
    if (!(e.meta && !e.ctrl && !e.shift && e.key === 'p')) return next(e)
    await refresh($, 4096)
    await openRail($, true)
    const list = await read($, prompts)
    const newest = list.at(-1)
    if (newest !== undefined) {
      const focused = await $.ui.focus({ requestId: PANE, key: newest.id })
      if (focused.deny !== undefined) {
        $.ui.toast('Prompt rail: clear the prompt box first to move into the rail')
      }
    }

    return {}
  })

  // The ring moving onto a row by the person's arrows scrolls the transcript
  // to that prompt.
  on('ui.focus', { requestId: PANE }, async ($, e, next) => {
    const result = await next(e)
    if (e.origin.kind === 'person' && e.element !== undefined) {
      void jumpTo($, e.element).catch(() => undefined)
    }

    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined) void refresh($, 200).catch(() => undefined)

    return result
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const list = await read($, prompts)
    const width = Math.max(10, (e.viewport?.columns ?? 28) - 8)

    return (
      <Box flexDirection="column">
        {list.length === 0 && <Text dimColor>No prompts yet.</Text>}
        {list.map((p, i) => (
          <Button
            key={p.id}
            plain
            onPress={async () => {
              const moved = await jumpTo($, p.id)
              if ('deny' in moved && moved.deny) {
                $.ui.toast(`Can't jump to #${i + 1}: ${moved.deny}`)
              }
            }}
          >
            <Text color="gray">── </Text>
            <Text bold>{String(i + 1).padStart(2)}</Text>
            <Text dimColor> {p.text.slice(0, width)}</Text>
          </Button>
        ))}
      </Box>
    )
  })
}
