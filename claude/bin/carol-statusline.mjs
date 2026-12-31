import fs from "node:fs";
import path from "node:path";
import {
  BOLD,
  COLOR_CRIT,
  COLOR_HIGH,
  COLOR_LOW,
  COLOR_MED,
  DEFAULT_TERMINAL_WIDTH,
  DIM,
  LABEL,
  RESET,
  ROLE_BG,
  SEGMENTS,
  buildBar,
  clean,
  ctxEmojiFor,
  findNewestSnapshot,
  fmtEta,
  parseJsonSafe,
  readCarolVersion,
  readStdinSync,
  thresholdColor,
  writeFileQuiet,
} from "../../bin/statusline-common.mjs";

const CAROL_ROOT = path.resolve(import.meta.dir, "..", "..");
const TMP_DIR = path.join(CAROL_ROOT, ".tmp");

const DEFAULT_FILL_PERCENT = 100;
const CACHE_TTL_1H = 3600;
const CACHE_TTL_5M = 300;

function formatWindow(rateLimits, name, nowSec) {
  const win = rateLimits?.[name] ?? {};
  const rawPct = Math.floor(Number(win.used_percentage) || 0);
  const resetsAt = Math.floor(Number(win.resets_at) || 0);
  const rem = resetsAt > 0 ? fmtEta(Math.max(0, resetsAt - nowSec)) : "";
  const pct = resetsAt > 0 && resetsAt <= nowSec ? 0 : rawPct;
  return { pct, rem };
}

function readTranscriptCache(transcriptPath, nowSec) {
  if (!transcriptPath) return { pct: 0, remaining: "" };
  let content;
  try {
    content = fs.readFileSync(transcriptPath, "utf8");
  } catch {
    return { pct: 0, remaining: "" };
  }

  const lines = content.split("\n");
  let anchor = "";
  let ttl = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const usage = entry.message?.usage ?? {};
    const hasCache = (Number(usage.cache_creation_input_tokens) || 0) > 0 ||
      (Number(usage.cache_read_input_tokens) || 0) > 0;
    if (!hasCache) continue;
    if (!anchor) anchor = String(entry.timestamp ?? "");
    const buckets = usage.cache_creation ?? {};
    if ((Number(buckets.ephemeral_1h_input_tokens) || 0) > 0) {
      ttl = CACHE_TTL_1H;
      break;
    }
    if ((Number(buckets.ephemeral_5m_input_tokens) || 0) > 0) {
      ttl = CACHE_TTL_5M;
      break;
    }
  }

  if (!anchor) return { pct: 0, remaining: "" };
  const epochMs = Date.parse(anchor);
  if (!Number.isFinite(epochMs)) return { pct: 0, remaining: "" };
  const activeTtl = ttl ?? CACHE_TTL_1H;
  const elapsed = Math.max(0, nowSec - epochMs / 1000);
  const cpct = Math.min(100, Math.floor((elapsed * 100) / activeTtl));
  const left = Math.max(0, Math.floor(activeTtl - elapsed));
  const cm = Math.floor(left / 60);
  const cs = left % 60;
  const remaining = cpct < 100 ? `${cm}m${String(cs).padStart(2, "0")}s` : "cold";
  return { pct: cpct, remaining };
}

function cacheThresholdColor(pct) {
  if (pct >= 75) return COLOR_LOW;
  if (pct >= 50) return COLOR_MED;
  if (pct >= 25) return COLOR_HIGH;
  return COLOR_CRIT;
}

const mode = process.argv[2] ?? "";
const snapshot = mode === "--weekly" ? findNewestSnapshot(TMP_DIR, "statusline_input.") : null;
const rawText = mode === "--weekly" ? (snapshot?.text ?? "") : readStdinSync();
const data = parseJsonSafe(rawText);

const nowSec = Math.floor(Date.now() / 1000);
const carolVersion = readCarolVersion(CAROL_ROOT, "?");
const divisor = Number(process.env.CAROL_CONTEXT_DIVISOR) || 0;
const fillPercent = Number(process.env.CAROL_CONTEXT_FILL_PERCENT) || DEFAULT_FILL_PERCENT;

const sessionId = clean(data.session_id);
const cw = data.context_window ?? {};
const pct = Math.floor(Number(cw.used_percentage) || 0);
const totalTokens = Math.floor(Number(cw.total_input_tokens) || 0);
const model = clean(String(data.model?.display_name ?? "").replace(/ \(1M context\)/g, "").trim());
const pctFloat = divisor > 0 && totalTokens > 0
  ? Math.min((totalTokens * 100) / divisor, 100)
  : Math.min(pct, 100);
const scaled = Math.min(Math.round((pctFloat * 100) / fillPercent), 100);

const rateLimits = data.rate_limits ?? {};
const rl = formatWindow(rateLimits, "five_hour", nowSec);
const wk = formatWindow(rateLimits, "seven_day", nowSec);
const transcriptPath = clean(data.transcript_path);

if (mode !== "--weekly") {
  writeFileQuiet(path.join(TMP_DIR, `statusline_input.${sessionId}.json`), rawText);
}

let agent = clean(String(data.agent?.name ?? "").trim()) || process.env.CAROL_ROLE || "";
if (!agent) {
  try {
    agent = fs.readFileSync(path.join(CAROL_ROOT, ".carol-role"), "utf8").replace(/\s+/g, "");
  } catch {}
}
agent = (agent || "CONDUCTOR").toUpperCase();

const cache = mode === "--weekly" ? { pct: 0, remaining: "" } : readTranscriptCache(transcriptPath, nowSec);

const wkColor = wk.pct > 0 ? thresholdColor(wk.pct) : DIM;
const wkLeft = wk.pct > 0 ? 100 - wk.pct : 0;
const wkBar = wk.pct > 0 ? buildBar(wk.pct, wkColor) : "";
const wkSegment = wk.pct > 0
  ? `  ${DIM}📅${RESET}${wkBar} ${wkColor}${wkLeft}%${RESET}${wk.rem ? ` ${DIM}${wk.rem}${RESET}` : ""}`
  : "";

if (mode === "--weekly") {
  process.stdout.write(`${wkSegment}\n`);
  process.exit(0);
}

const ctxColor = thresholdColor(scaled);
const ctxEmoji = ctxEmojiFor(scaled);
const ctxBar = buildBar(scaled, ctxColor);

const roleBg = ROLE_BG[agent] ?? ROLE_BG.DEFAULT;
const roleLabel = `  ${roleBg}${BOLD} ${agent} ${RESET}`;
const roleW = 2 + 1 + agent.length + 1;
const ctxW = 2 + 2 + SEGMENTS;

const rlColor = rl.pct > 0 ? thresholdColor(rl.pct) : DIM;
const rlLeft = rl.pct > 0 ? 100 - rl.pct : 0;
const rlBar = rl.pct > 0 ? buildBar(rl.pct, rlColor) : "";
const rlSegment = rl.pct > 0
  ? `  ${DIM}🕔${RESET}${rlBar} ${rlColor}${rlLeft}%${RESET}${rl.rem ? ` ${DIM}${rl.rem}${RESET}` : ""}`
  : "";

const cacheColor = cache.remaining ? cacheThresholdColor(cache.pct) : DIM;
const cacheLeft = cache.remaining ? 100 - cache.pct : 0;
const cacheBar = cache.remaining ? buildBar(cache.pct, cacheColor) : "";
const cacheSegment = cache.remaining
  ? `  ${DIM}⏳${RESET}${cacheBar} ${cacheColor}${cacheLeft}%${RESET} ${DIM}${cache.remaining}${RESET}`
  : "";

const rlLeftStr = String(rlLeft);
const wkLeftStr = String(wkLeft);
const cacheLeftStr = String(cacheLeft);

const rlPctW = rl.pct > 0 ? 2 + 2 + rlLeftStr.length + 1 : 0;
const rlFullW = rl.pct > 0 ? 2 + 2 + SEGMENTS + 1 + rlLeftStr.length + 1 + (rl.rem ? 1 + rl.rem.length : 0) : 0;

const wkPctW = wk.pct > 0 ? 2 + 2 + wkLeftStr.length + 1 : 0;
const wkFullW = wk.pct > 0 ? 2 + 2 + SEGMENTS + 1 + wkLeftStr.length + 1 + (wk.rem ? 1 + wk.rem.length : 0) : 0;

const cachePctW = cache.remaining ? 2 + 2 + cacheLeftStr.length + 1 : 0;
const cacheFullW = cache.remaining ? 2 + 2 + SEGMENTS + 1 + cacheLeftStr.length + 1 + 1 + cache.remaining.length : 0;

const verW = 2 + carolVersion.length + 9;
const modelW = 2 + model.length;

const t1 = roleW + ctxW;
const t2 = t1 + rlPctW + wkPctW + cachePctW;
const t3 = t1 + rlFullW + wkFullW + cacheFullW;
const t4 = verW + roleW + modelW + ctxW + rlFullW + wkFullW + cacheFullW;

const cols = Number(process.env.COLUMNS) || process.stdout.columns || DEFAULT_TERMINAL_WIDTH;

let out;
if (cols >= t4) {
  out = `${LABEL}◈ CAROL v${carolVersion}${RESET}${roleLabel}  ${DIM}${model}${RESET}  ${ctxEmoji}${ctxBar}${rlSegment}${wkSegment}${cacheSegment}`;
} else if (cols >= t3) {
  out = `${roleLabel}  ${ctxEmoji}${ctxBar}${rlSegment}${wkSegment}${cacheSegment}`;
} else if (cols >= t2) {
  const rlShort = rl.pct > 0 ? `  ${DIM}🕔${RESET}${rlColor}${rlLeft}%${RESET}` : "";
  const wkShort = wk.pct > 0 ? `  ${DIM}📅${RESET}${wkColor}${wkLeft}%${RESET}` : "";
  const cacheShort = cache.remaining ? `  ${DIM}⏳${RESET}${cacheColor}${cacheLeft}%${RESET}` : "";
  out = `${roleLabel}  ${ctxEmoji}${ctxBar}${rlShort}${wkShort}${cacheShort}`;
} else {
  out = `${roleLabel}  ${ctxEmoji}${ctxBar}`;
}

process.stdout.write(`${out}\n`);
