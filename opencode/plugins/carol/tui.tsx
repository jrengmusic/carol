import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createMemo, createSignal, Show } from 'solid-js'
import { Plugin, usePlugin } from '@opencode/plugin/tui'

const CAROL_ROOT = path.join(os.homedir(), '.carol')
const VERSION_PATH = path.join(CAROL_ROOT, 'VERSION')
const BAR_SEGMENTS = 10
const DEFAULT_CONTEXT_LIMIT = 1_000_000
const DEFAULT_TERM_COLS = 120
const RESERVED_FOOTER_COLS = 54
const TICK_INTERVAL_MS = 1_000
const STATS_POLL_MS = 30_000
const CACHE_TTL_1H_SEC = 3_600
const CACHE_TTL_5M_SEC = 300
const GOOGLE_PROVIDER_ID = 'google-ai-plan'

const PALETTE = Object.freeze({
  bgDark: '#303030',
  bunkerFg: '#090d12',
  dim: '#33535b',
  label: '#699daa',
  tierLow: '#33535b',
  tierMid: '#0096a0',
  tierWarn: '#c87832',
  tierHot: '#fc704c',
})

const ROLE_COLORS = Object.freeze({
  CONDUCTOR: '#00c8d8',
  ORACLE: '#d97729',
  MACHINIST: '#a0a0a0',
  DEFAULT: '#4e8c93',
})

const CONTEXT_TIERS = [
  { min: 75, color: PALETTE.tierHot, emoji: '🥵' },
  { min: 50, color: PALETTE.tierWarn, emoji: '😟' },
  { min: 25, color: PALETTE.tierMid, emoji: '😐' },
  { min: 0, color: PALETTE.tierLow, emoji: '😊' },
]

const CACHE_TIERS = [
  { min: 75, color: PALETTE.tierLow },
  { min: 50, color: PALETTE.tierMid },
  { min: 25, color: PALETTE.tierWarn },
  { min: 0, color: PALETTE.tierHot },
]

function readCarolVersion() {
  try {
    return readFileSync(VERSION_PATH, 'utf8').trim() || '?'
  } catch {
    return '?'
  }
}

function readDefaultRole() {
  try {
    const raw = process.env.OPENCODE_CONFIG_CONTENT
    if (raw) {
      const parsed = JSON.parse(raw)
      if (typeof parsed.default_agent === 'string' && parsed.default_agent.trim().length > 0) {
        return parsed.default_agent.trim().toUpperCase()
      }
    }
  } catch {
    // ignore malformed env
  }
  return 'CONDUCTOR'
}

function readTermCols(rendererWidth?: number) {
  if (typeof rendererWidth === 'number' && rendererWidth > 0) return rendererWidth
  if (typeof process.stdout.columns === 'number' && process.stdout.columns > 0) return process.stdout.columns
  return DEFAULT_TERM_COLS
}

function pickContextTier(pct: number) {
  return CONTEXT_TIERS.find((tier) => pct >= tier.min) ?? CONTEXT_TIERS[CONTEXT_TIERS.length - 1]
}

function pickCacheTier(elapsedPct: number) {
  return CACHE_TIERS.find((tier) => elapsedPct >= tier.min) ?? CACHE_TIERS[CACHE_TIERS.length - 1]
}

function makeBar(pct: number) {
  const clamped = Math.max(0, Math.min(100, pct))
  const filled = Math.floor((clamped * BAR_SEGMENTS) / 100)
  return {
    filled: '█'.repeat(filled),
    empty: ' '.repeat(BAR_SEGMENTS - filled),
  }
}

function formatCompactTokens(total: number) {
  if (total >= 1_000_000) return `${(total / 1_000_000).toFixed(1)}M`
  if (total >= 1_000) return `${Math.round(total / 1_000)}k`
  return `${total}`
}

function formatDuration(seconds: number) {
  const left = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(left / 60)
  const secs = left % 60
  return `${mins}m${secs < 10 ? '0' : ''}${secs}s`
}

function fetchTodayModelBurn(callback: (burnByKey: Record<string, number>) => void) {
  execFile('opencode', ['stats', '--days', '0', '--models', '--json'], { timeout: 5_000 }, (err, stdout) => {
    if (err || !stdout) return
    try {
      const data = JSON.parse(stdout)
      const map: Record<string, number> = {}
      const models = Array.isArray(data?.models) ? data.models : []
      for (const entry of models) {
        const providerID = entry?.model?.providerID ?? ''
        const id = entry?.model?.id ?? ''
        const variant = entry?.model?.variant ?? ''
        const t = entry?.tokens ?? {}
        const sum = (t.input ?? 0) + (t.output ?? 0) + (t.reasoning ?? 0) + (t.cache?.read ?? 0) + (t.cache?.write ?? 0)
        const fullKey = `${providerID}/${id}#${variant}`
        const baseKey = `${providerID}/${id}`
        map[fullKey] = (map[fullKey] ?? 0) + sum
        map[baseKey] = (map[baseKey] ?? 0) + sum
      }
      callback(map)
    } catch {
      // ignore parse errors
    }
  })
}

function ProgressBar(props: { filled: string; empty: string; color: string }) {
  return (
    <box flexDirection="row" gap={0} flexShrink={0}>
      <Show when={props.filled.length > 0}>
        <text bg={PALETTE.bgDark} fg={props.color} bold wrapMode="none" flexShrink={0}>
          {props.filled}
        </text>
      </Show>
      <Show when={props.empty.length > 0}>
        <text bg={PALETTE.bgDark} wrapMode="none" flexShrink={0}>
          {props.empty}
        </text>
      </Show>
    </box>
  )
}

export default Plugin.define({
  id: 'carol.tui',
  setup(context) {
    const version = readCarolVersion()
    const versionText = `◈ CAROL v${version}`
    const fallbackRole = readDefaultRole()
    const [nowMs, setNowMs] = createSignal(Date.now())
    const [termCols, setTermCols] = createSignal(readTermCols((context.renderer as { width?: number })?.width))
    const [burnMap, setBurnMap] = createSignal<Record<string, number>>({})

    const refreshBurn = () => fetchTodayModelBurn(setBurnMap)
    refreshBurn()

    const onResize = () => setTermCols(readTermCols((context.renderer as { width?: number })?.width))
    process.stdout.on('resize', onResize)

    const tickTimer = setInterval(() => {
      setNowMs(Date.now())
      const nextCols = readTermCols((context.renderer as { width?: number })?.width)
      if (nextCols !== termCols()) setTermCols(nextCols)
    }, TICK_INTERVAL_MS)
    const statsTimer = setInterval(refreshBurn, STATS_POLL_MS)
    const stopDone = context.data.on('session.execution.succeeded', () => {
      setNowMs(Date.now())
      refreshBurn()
    })

    function CarolSessionBar() {
      const ctx = usePlugin()

      const sessionID = createMemo(() => {
        const route = ctx.ui.router.current() as { type?: string; sessionID?: string } | undefined
        return route?.type === 'session' ? route.sessionID ?? '' : ''
      })

      const latestAssistant = createMemo(() => {
        const sid = sessionID()
        if (!sid) return undefined
        const messages = (ctx.data.session.message.list(sid) ?? []) as Array<Record<string, any>>
        for (let i = messages.length - 1; i >= 0; i -= 1) {
          const msg = messages[i]
          if (msg?.type === 'assistant' && msg?.tokens) return msg
        }
        return undefined
      })

      const activeModel = createMemo(() => {
        const current = ctx.ui.model.current() as { providerID?: string; modelID?: string; id?: string; variant?: string } | undefined
        const msgModel = latestAssistant()?.model as { providerID?: string; id?: string; variant?: string } | undefined
        const providerID = current?.providerID ?? msgModel?.providerID ?? ''
        const modelID = current?.modelID ?? current?.id ?? msgModel?.id ?? ''
        const variant = current?.variant ?? msgModel?.variant ?? ''
        const loc = ctx.location ?? ctx.data.location.default()
        const list = (loc ? ctx.data.location.model.list(loc) : []) ?? []
        const matched = (list as Array<Record<string, any>>).find(
          (m) => m?.providerID === providerID && (m?.id === modelID || m?.modelID === modelID),
        )
        const contextLimit = matched?.limit?.context ?? DEFAULT_CONTEXT_LIMIT
        return { providerID, modelID, variant, contextLimit }
      })

      const contextMetric = createMemo(() => {
        const msg = latestAssistant()
        const tokens = msg?.tokens
        const used = tokens
          ? (tokens.input ?? 0) + (tokens.cache?.read ?? 0) + (tokens.cache?.write ?? 0)
          : 0
        const limit = activeModel().contextLimit || DEFAULT_CONTEXT_LIMIT
        const pct = Math.min(100, Math.round((used * 100) / limit))
        return { pct, tier: pickContextTier(pct), bar: makeBar(pct) }
      })

      const cacheMetric = createMemo(() => {
        const msg = latestAssistant()
        if (!msg) return undefined
        const cache = msg.tokens?.cache
        const hasCache = (cache?.read ?? 0) > 0 || (cache?.write ?? 0) > 0
        if (!hasCache) return undefined
        const anchorMs = msg.time?.completed ?? msg.time?.created
        if (!anchorMs) return undefined
        const ttlSec = activeModel().providerID === GOOGLE_PROVIDER_ID ? CACHE_TTL_5M_SEC : CACHE_TTL_1H_SEC
        const elapsedSec = Math.max(0, (nowMs() - anchorMs) / 1_000)
        const elapsedPct = Math.min(100, Math.floor((elapsedSec * 100) / ttlSec))
        const leftPct = 100 - elapsedPct
        const remaining = elapsedPct < 100 ? formatDuration(ttlSec - elapsedSec) : 'cold'
        return {
          elapsedPct,
          leftPct,
          remaining,
          tier: pickCacheTier(elapsedPct),
          bar: makeBar(elapsedPct),
        }
      })

      const todayBurn = createMemo(() => {
        const { providerID, modelID, variant } = activeModel()
        const map = burnMap()
        const total = map[`${providerID}/${modelID}#${variant}`] ?? map[`${providerID}/${modelID}`] ?? 0
        return total > 0 ? formatCompactTokens(total) : ''
      })

      const tier = createMemo(() => {
        const avail = Math.max(0, termCols() - RESERVED_FOOTER_COLS)
        const cm = cacheMetric()
        const burn = todayBurn()
        const verW = versionText.length + 2
        const ctxBarW = 2 + BAR_SEGMENTS
        const ctxCompactW = 2
        const cacheBarW = cm ? 2 + 2 + BAR_SEGMENTS + 1 + `${cm.leftPct}%`.length + 1 + cm.remaining.length : 0
        const cacheCompactW = cm ? 2 + 2 + `${cm.leftPct}%`.length : 0
        const burnW = burn.length > 0 ? 2 + 3 + burn.length : 0

        const t4 = verW + ctxBarW + cacheBarW + burnW
        const t3 = ctxBarW + cacheBarW + burnW
        const t2 = ctxBarW + cacheCompactW + burnW
        const t1 = ctxCompactW + cacheCompactW + burnW

        if (avail >= t4) return 4
        if (avail >= t3) return 3
        if (avail >= t2) return 2
        if (avail >= t1) return 1
        return 0
      })

      return (
        <box flexDirection="row" gap={2} flexShrink={0}>
          <Show when={tier() >= 4}>
            <text fg={PALETTE.label} wrapMode="none" flexShrink={0}>
              {versionText}
            </text>
          </Show>
          <box flexDirection="row" gap={0} flexShrink={0}>
            <text wrapMode="none" flexShrink={0}>
              {contextMetric().tier.emoji}
            </text>
            <Show when={tier() >= 2}>
              <ProgressBar
                filled={contextMetric().bar.filled}
                empty={contextMetric().bar.empty}
                color={contextMetric().tier.color}
              />
            </Show>
          </box>
          <Show when={tier() >= 1 && cacheMetric()}>
            {(cm) => (
              <box flexDirection="row" gap={1} flexShrink={0}>
                <box flexDirection="row" gap={0} flexShrink={0}>
                  <text fg={PALETTE.dim} wrapMode="none" flexShrink={0}>
                    ⏳
                  </text>
                  <Show when={tier() >= 3}>
                    <ProgressBar
                      filled={cm().bar.filled}
                      empty={cm().bar.empty}
                      color={cm().tier.color}
                    />
                  </Show>
                </box>
                <text fg={cm().tier.color} wrapMode="none" flexShrink={0}>
                  {`${cm().leftPct}%`}
                </text>
                <Show when={tier() >= 3}>
                  <text fg={PALETTE.dim} wrapMode="none" flexShrink={0}>
                    {cm().remaining}
                  </text>
                </Show>
              </box>
            )}
          </Show>
          <Show when={tier() >= 1 && todayBurn().length > 0}>
            <text fg={PALETTE.dim} wrapMode="none" flexShrink={0}>
              {`🔥 ${todayBurn()}`}
            </text>
          </Show>
        </box>
      )
    }

    const disposePrompt = context.ui.slot({
      append: 'prompt.footer',
      render: () => <CarolSessionBar />,
    })

    const disposeHome = context.ui.slot({
      append: 'home.footer.status',
      render: () => (
        <box flexDirection="row" gap={1} flexShrink={0}>
          <text fg={PALETTE.label} wrapMode="none" flexShrink={0}>
            {versionText}
          </text>
          <text bg={ROLE_COLORS[fallbackRole as keyof typeof ROLE_COLORS] ?? ROLE_COLORS.DEFAULT} fg={PALETTE.bunkerFg} bold wrapMode="none" flexShrink={0}>
            {` ${fallbackRole} `}
          </text>
        </box>
      ),
    })

    return () => {
      process.stdout.off('resize', onResize)
      clearInterval(tickTimer)
      clearInterval(statsTimer)
      stopDone()
      disposePrompt()
      disposeHome()
    }
  },
})
