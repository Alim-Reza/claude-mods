export type Pr = {
  repo: string
  repoName: string
  number: number
  title: string
  url: string
  branch: string
  isDraft: boolean
  updatedAt: string
  reviewDecision: string | null
  unresolved: number
  /** unresolved threads where I'm not the last commenter */
  unreplied: number
}

export type FetchStatus = {
  isLoading: boolean
  error?: string
  fetchedAt?: number
}

export type PilotView = 'list' | 'prompt'

declare module 'claude-code' {
  interface PluginState {
    'pr-pilot': {
      prs: Shaped<Pr[]>
      status: FetchStatus
      view: PilotView
      draft: string
    }
  }
}
