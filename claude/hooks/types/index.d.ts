declare module 'claude-code' {
  interface PluginState {
    carol: {
      stepCount: number
      armedAtMs: number
      isNoGateArmed: boolean
      isGitInstructed: boolean
      sessionAgentType: string
      isContractChecked: boolean
      isCompactPending: boolean
      isCompactArmed: boolean
      isSprintLogInjected: boolean
      isPlanAuditPending: boolean
      isAuditInstructed: boolean
      isPlanContractPending: boolean
      isBuildGranted: boolean
      isDiscoveryReady: boolean
      searchedAgents: string[]
      unreadBriefPaths: string[]
      workerBackend: string
      sprint: { logMs: number; events: string[] }
      liveSubagents: { logMs: number; agents: { id: string; role: string; busy: boolean }[] }
    }
  }
}
