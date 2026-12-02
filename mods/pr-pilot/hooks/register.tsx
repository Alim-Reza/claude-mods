import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { FetchStatus, PilotView, Pr } from '../types'

const PANE = 'pr-pilot'
const TITLE = 'Pull requests'

const prs = atom({ plugin: 'pr-pilot', key: 'prs' } as const, [], { shape: 'prs-3' })
const status = atom({ plugin: 'pr-pilot', key: 'status' } as const, { isLoading: false } as FetchStatus)
const view = atom({ plugin: 'pr-pilot', key: 'view' } as const, 'list' as PilotView)
const draft = atom({ plugin: 'pr-pilot', key: 'draft' } as const, '')

// ---------- config ----------

type Config = {
  prs: { org?: string; repos: string[]; exclude_repos: string[]; include_drafts: boolean }
  repo_paths: Record<string, string>
  default_base_dir: string
  refresh_minutes: number
  unresolved_alert_minutes: number
  claude_args: string[]
  ghostty_window?: number
}

const DEFAULT_CONFIG: Config = {
  prs: { repos: [], exclude_repos: [], include_drafts: true },
  repo_paths: {},
  default_base_dir: '~/devroot',
  refresh_minutes: 5,
  unresolved_alert_minutes: 60,
  claude_args: [],
}

async function home($: EngineInterface): Promise<string> {
  return (await $.env.get('HOME')) ?? '/tmp'
}

function expand(path: string, homeDir: string): string {
  return path === '~' ? homeDir : path.startsWith('~/') ? homeDir + path.slice(1) : path
}

async function configDir($: EngineInterface): Promise<string> {
  return `${await home($)}/.config/pr-pilot`
}

async function loadConfig($: EngineInterface): Promise<Config> {
  const path = `${await configDir($)}/config.json`
  if (!(await $.fs.exists(path))) {
    await $.fs.write(path, JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n')
    return DEFAULT_CONFIG
  }
  const raw = JSON.parse(await $.fs.read(path)) as Partial<Config>
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    prs: { ...DEFAULT_CONFIG.prs, ...(raw.prs ?? {}) },
    repo_paths: { ...(raw.repo_paths ?? {}) },
  }
}

// ---------- prompt template ----------

async function promptPaths($: EngineInterface) {
  return {
    user: `${await configDir($)}/prompts/review.md`,
    shipped: `${$.plugin.root}/prompts/review.md`,
  }
}

async function loadTemplate($: EngineInterface): Promise<string> {
  const { user, shipped } = await promptPaths($)
  return $.fs.read((await $.fs.exists(user)) ? user : shipped)
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, name: string) => vars[name] ?? all)
}

// ---------- GitHub ----------

function jiraKey(text: string): string | undefined {
  // "ABC-123 ..." anywhere, or "Abc 123 ..." at the start
  const m = /\b([A-Za-z][A-Za-z0-9]{1,9})-(\d+)\b/.exec(text) ?? /^([A-Za-z][A-Za-z0-9]{1,9}) (\d{2,})\b/.exec(text)
  const [, project, num] = m ?? []
  return project && num ? `${project.toUpperCase()}-${num}` : undefined
}

const PR_QUERY = `query($q: String!) {
  viewer { login }
  search(query: $q, type: ISSUE, first: 100) {
    nodes {
      ... on PullRequest {
        number title url isDraft updatedAt headRefName reviewDecision
        repository { name nameWithOwner }
        reviewThreads(first: 100) { nodes { isResolved comments(last: 1) { nodes { author { login } } } } }
      }
    }
  }
}`

type PrNode = {
  number?: number; title: string; url: string; isDraft: boolean; updatedAt: string
  headRefName: string; reviewDecision: string | null
  repository: { name: string; nameWithOwner: string }
  reviewThreads: { nodes: ReviewThread[] }
}

type ReviewThread = { isResolved: boolean; comments: { nodes: { author: { login: string } | null }[] } }

/** Unresolved threads, and those among them where someone other than me spoke last. */
function threadCounts(threads: ReviewThread[], me: string): { unresolved: number; unreplied: number } {
  const open = threads.filter(t => !t.isResolved)
  const unreplied = open.filter(t => t.comments.nodes.at(-1)?.author?.login !== me).length
  return { unresolved: open.length, unreplied }
}

async function refresh($: EngineInterface): Promise<void> {
  await update($, status, s => ({ ...s, isLoading: true }))
  try {
    const cfg = await loadConfig($)
    const scope = cfg.prs.repos.length > 0
      ? cfg.prs.repos.map(r => `repo:${r}`).join(' ')
      : cfg.prs.org ? `org:${cfg.prs.org}` : ''
    const q = `is:pr is:open author:@me archived:false ${scope}`.trim()
    const { exitCode, stdout, stderr } = await $.process.run(
      ['gh', 'api', 'graphql', '-f', `q=${q}`, '-f', `query=${PR_QUERY}`],
      { timeoutMs: 60_000 },
    )
    if (exitCode !== 0) throw new Error(stderr.trim() || `gh exited with ${exitCode}`)
    const body = JSON.parse(stdout) as { data?: { viewer: { login: string }; search: { nodes: PrNode[] } }; errors?: { message: string }[] }
    if (!body.data) throw new Error(body.errors?.map(x => x.message).join('\n') ?? 'GitHub returned no data')
    const me = body.data.viewer.login
    const list: Pr[] = body.data.search.nodes
      .filter(r => r.number !== undefined)
      .filter(r => cfg.prs.include_drafts || !r.isDraft)
      .filter(r => !cfg.prs.exclude_repos.includes(r.repository.nameWithOwner))
      .map(r => ({
        repo: r.repository.nameWithOwner, repoName: r.repository.name, number: r.number ?? 0,
        title: r.title, url: r.url, branch: r.headRefName, isDraft: r.isDraft, updatedAt: r.updatedAt,
        reviewDecision: r.reviewDecision,
        ...threadCounts(r.reviewThreads.nodes, me),
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    await update($, prs, () => list)
    await update($, status, () => ({ isLoading: false, fetchedAt: Date.now() }))
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    await update($, status, s => ({ ...s, isLoading: false, error: message }))
  }
}

async function alertUnresolved($: EngineInterface): Promise<void> {
  await refresh($)
  const open = (await read($, prs)).filter(p => p.unresolved > 0)
  if (open.length === 0) return
  const total = open.reduce((n, p) => n + p.unresolved, 0)
  const unreplied = open.reduce((n, p) => n + p.unreplied, 0)
  const list = open.map(p => `${p.branch} (${p.unresolved}/${p.unreplied})`).join(', ')
  $.ui.toast(`${total} open, ${unreplied} new review threads on ${open.length} PRs: ${list}`)
}

// ---------- launching ----------

async function folderFor($: EngineInterface, cfg: Config, pr: Pr, key?: string): Promise<string> {
  const h = await home($)
  const base = expand(cfg.default_base_dir, h)
  const mapped = cfg.repo_paths[pr.repo]
  const candidates = [
    mapped && expand(mapped, h),
    key && `${base}/${pr.repoName}-${key}`,
    `${base}/${pr.repoName}-${pr.branch}`,
    `${base}/${pr.repoName}`,
  ].filter((p): p is string => Boolean(p))
  for (const dir of candidates) if (await $.fs.exists(dir)) return dir
  return base
}

async function launch($: EngineInterface, pr: Pr): Promise<void> {
  try {
    const cfg = await loadConfig($)
    const key = jiraKey(pr.branch) ?? jiraKey(pr.title)
    const cwd = await folderFor($, cfg, pr, key)
    const prompt = fill(await loadTemplate($), {
      repo: pr.repo, repo_name: pr.repoName, number: String(pr.number), title: pr.title,
      url: pr.url, branch: pr.branch, jira: key ?? 'none found', cwd,
    })
    const env: Record<string, string> = {}
    if (cfg.ghostty_window !== undefined) {
      env.GHOSTTY_TAB_WINDOW = `/com/mitchellh/ghostty/window/${cfg.ghostty_window}`
    }
    const { exitCode, stderr } = await $.process.run(
      ['bash', `${$.plugin.root}/scripts/ghostty-tab-open`, '-C', cwd, '-t', pr.branch, '--',
        // keep Claude from replacing the tab title with its own
        'env', 'CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1', 'claude', ...cfg.claude_args, prompt],
      { env },
    )
    if (exitCode !== 0) throw new Error(stderr.trim() || `ghostty-tab-open exited with ${exitCode}`)
    $.ui.toast(`${pr.branch} opened in a new Ghostty tab (${cwd.replace(await home($), '~')})`)
  } catch (err) {
    $.ui.toast(`Couldn't open ${pr.branch}: ${err instanceof Error ? err.message : String(err)}`)
  }
}

// ---------- prompt editor ----------

async function openEditor($: EngineInterface): Promise<void> {
  const text = await loadTemplate($)
  await update($, draft, () => text)
  await update($, view, () => 'prompt')
}

async function saveDraft($: EngineInterface, text: string): Promise<void> {
  const { user } = await promptPaths($)
  await $.fs.write(user, text)
  $.ui.toast('Prompt saved')
}

async function resetDraft($: EngineInterface): Promise<void> {
  const { shipped } = await promptPaths($)
  const text = await $.fs.read(shipped)
  await update($, draft, () => text)
}

// ---------- helpers ----------

// "31h", "4d", "now"
function age(iso: string | number): string {
  const ms = Date.now() - (typeof iso === 'number' ? iso : Date.parse(iso))
  const m = Math.round(ms / 60_000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m`
  const h = Math.round(m / 60)
  if (h < 48) return `${h}h`
  return `${Math.round(h / 24)}d`
}

const DECISION: Record<string, { label: string; color: 'success' | 'error' | 'warning' }> = {
  APPROVED: { label: 'approved', color: 'success' },
  CHANGES_REQUESTED: { label: 'changes requested', color: 'error' },
  REVIEW_REQUIRED: { label: 'review needed', color: 'warning' },
}

// ---------- hooks ----------

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'prs', description: 'Show your open pull requests in a pane' })
    void $.ui.open({ id: PANE, title: TITLE })
    void refresh($)
    void loadConfig($).then(cfg => {
      $.clock.every(Math.max(1, cfg.refresh_minutes) * 60_000, () => void refresh($))
      if (cfg.unresolved_alert_minutes > 0) {
        $.clock.every(cfg.unresolved_alert_minutes * 60_000, () => void alertUnresolved($))
      }
    })
    return next(e)
  })

  on('command.run', { command: 'prs' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })
    void refresh($)
    return { text: 'Pull requests pane opened.' }
  })

  // alt+r at the prompt: show the pane and give it the keys, the ring on the
  // first PR's Review & plan (Refresh when there is none). Arrows / Tab walk
  // the buttons, Enter presses, Esc hands the keys back to the prompt.
  on('ui.key', { component: 'Prompt' }, async ($, e, next) => {
    if (!(e.meta && !e.ctrl && !e.shift && e.key === 'r')) return next(e)
    await $.ui.open({ id: PANE, title: TITLE, focus: true })
    const first = (await read($, prs))[0]
    const key = (await read($, view)) !== 'list'
      ? 'back'
      : first !== undefined ? `launch-${first.repo}-${first.number}` : 'refresh'
    const focused = await $.ui.focus({ requestId: PANE, key })
    if (focused.deny !== undefined) {
      $.ui.toast('PR pilot: clear the prompt box first to move into the pane')
    }
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const mode = await read($, view)

    if (mode === 'prompt') {
      const text = await read($, draft)
      // the pane's own room, less the button row, 3 text rows and some slack for wrapping
      const room = e.props.scroll?.bodyRows ?? (e.viewport?.rows ?? 30) - 6
      const rows = Math.max(4, room - 7)
      return (
        <Box flexDirection="column">
          <Box flexDirection="row" gap={1}>
            <Button key="back" onPress={() => void update($, view, () => 'list')}>← Back</Button>
            <Button key="save" variant="primary" onPress={() => void read($, draft).then(t => saveDraft($, t))}>
              Save
            </Button>
            <Button key="reset" onPress={() => void resetDraft($)}>Reset to default</Button>
          </Box>
          <Text dimColor wrap="wrap">
            Variables: {'{{repo}} {{repo_name}} {{number}} {{title}} {{branch}} {{url}} {{jira}} {{cwd}}'}
          </Text>
          <Text dimColor>Enter saves; Shift+Enter adds a line.</Text>
          <Input
            key="prompt"
            rows={rows}
            value={text}
            submitLabel="save"
            autoFocus
            onInput={value => void update($, draft, () => value)}
            onSubmit={value => {
              void update($, draft, () => value)
              void saveDraft($, value)
            }}
          />
        </Box>
      )
    }

    const list = await read($, prs)
    const st = await read($, status)

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1} marginBottom={1}>
          <Button key="refresh" onPress={() => void refresh($)}>Refresh</Button>
          <Button key="edit-prompt" onPress={() => void openEditor($)}>Edit prompt</Button>
          {st.isLoading && <Text dimColor>refreshing…</Text>}
        </Box>
        {st.error && (
          <Box flexDirection="column" marginBottom={1}>
            <Text color="error" wrap="wrap">{st.error}</Text>
            {/SAML|SSO/i.test(st.error) && (
              <Text dimColor wrap="wrap">
                Your GitHub token needs SSO approval for this org. Open the link above, approve it, then press Refresh.
              </Text>
            )}
          </Box>
        )}
        {list.length === 0 && !st.isLoading && !st.error && <Text dimColor>No open pull requests.</Text>}
        {list.map(pr => {
          const decision = pr.reviewDecision ? DECISION[pr.reviewDecision] : undefined
          return (
            <Box key={`pr-${pr.repo}-${pr.number}`} flexDirection="column" marginBottom={1}>
              <Text wrap="truncate-end">
                <Text bold color="suggestion">{pr.branch}</Text>
                <Text dimColor> #{pr.number}</Text>
                {decision && <Text color={decision.color}> ●</Text>}
                <Text dimColor> {age(pr.updatedAt)}</Text>
                {pr.isDraft && <Text color="subtle"> draft</Text>}
              </Text>
              <Text wrap="truncate-end">{pr.title}</Text>
              <Text wrap="truncate-end">
                {pr.unresolved > 0
                  ? <Text>
                      <Text color="warning">{pr.unresolved} open</Text>
                      <Text dimColor> · </Text>
                      <Text color={pr.unreplied > 0 ? 'error' : 'success'}>{pr.unreplied} new</Text>
                    </Text>
                  : <Text color="success">no open threads</Text>}
                <Text dimColor> · {pr.repoName}</Text>
              </Text>
              <Box flexDirection="row">
                <Button key={`launch-${pr.repo}-${pr.number}`} variant="primary" onPress={() => void launch($, pr)}>
                  {'Review & plan'}
                </Button>
              </Box>
            </Box>
          )
        })}
      </Box>
    )
  })
}
