export type PromptMark = { id: string; text: string }

declare module 'claude-code' {
  interface PluginState {
    'prompt-rail': { prompts: Shaped<PromptMark[]> }
  }
}
