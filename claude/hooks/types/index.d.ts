declare module 'claude-code' {
  interface PluginState {
    carol: {
      stepCount: number
      armedAtMs: number
      isNoGateArmed: boolean
      isGitInstructed: boolean
      sessionAgentType: string
      isContractChecked: boolean
      excerptReceipts: Record<string, Record<string, string[]>>
      isCompactPending: boolean
      isSprintLogInjected: boolean
    }
  }
}
