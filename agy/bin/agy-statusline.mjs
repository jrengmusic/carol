import fs from "node:fs";
import path from "node:path";
import {
  BOLD,
  COLOR_CRIT,
  COLOR_HIGH,
  COLOR_LOW,
  DEFAULT_TERMINAL_WIDTH,
  DIM,
  GIT,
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

const DEFAULT_FILL_PERCENT = 80;
const CACHE_CLIFF_SECONDS = 600;
const CACHE_COLD_SECONDS = 1800;
const CACHE_HIT_GOOD = 75;
const CACHE_HIT_WARN = 40;

function quotaInfo(quota, key) {
  const entry = quota?.[key];
  if (entry && typeof entry === "object" && Object.hasOwn(entry, "remaining_fraction")) {
    const frac = Number(entry.remaining_fraction ?? 1);
    const left = Math.max(0, Math.min(100, Math.round((Number.isFinite(frac) ? frac : 1) * 100)));
    const sec = Math.floor(Number(entry.reset_in_seconds ?? 0) || 0);
    return { has: true, used: 100 - left, left, sec };
  }
  return { has: false, used: 0, left: 0, sec: 0 };
}

function renderQuota(icon, q) {
  if (!q.has) return { full: "", fullW: 0, short: "", shortW: 0 };
  const clr = thresholdColor(q.used);
  const bar = buildBar(q.used, clr);
  const eta = fmtEta(q.sec);
  const etaPart = eta ? ` ${DIM}${eta}${RESET}` : "";
  const etaW = eta ? 1 + eta.length : 0;
  const leftStr = String(q.left);
  return {
    full: `  ${DIM}${icon}${RESET}${bar} ${clr}${leftStr}%${RESET}${etaPart}`,
    fullW: 2 + 2 + SEGMENTS + 1 + leftStr.length + 1 + etaW,
    short: `  ${DIM}${icon}${RESET}${clr}${leftStr}%${RESET}`,
    shortW: 2 + 2 + leftStr.length + 1,
  };
}

const mode = process.argv[2] ?? "";
const snapshot = mode === "--weekly" ? findNewestSnapshot(TMP_DIR, "statusline_agy_") : null;
const rawText = mode === "--weekly" ? (snapshot?.text ?? "") : readStdinSync();
const data = parseJsonSafe(rawText);

const carolVersion = readCarolVersion(CAROL_ROOT, "0.0.35");
const divisor = Number(process.env.CAROL_CONTEXT_DIVISOR) || 0;
const fillPercent = Number(process.env.CAROL_CONTEXT_FILL_PERCENT) || DEFAULT_FILL_PERCENT;

const sessionId = clean(data.session_id) || "default";
const model = clean(String(data.model?.display_name ?? "").replace(/ \(1M context\)/g, "").trim());
const modelLower = model.toLowerCase();

const cw = data.context_window ?? {};
const rawPct = Number(cw.used_percentage) || 0;
const totalTokens = Math.floor(Number(cw.total_input_tokens) || 0);
const totalOut = Math.floor(Number(cw.total_output_tokens) || 0);
const curIn = Math.floor(Number(cw.current_usage?.input_tokens) || 0);
const curCr = Math.floor(Number(cw.current_usage?.cache_read_input_tokens) || 0);
const cacheHit = curIn + curCr > 0 ? Math.round((curCr * 100) / (curIn + curCr)) : null;

const pctFloat = divisor > 0 && totalTokens > 0
  ? Math.min((totalTokens * 100) / divisor, 100)
  : Math.max(0, Math.min(rawPct, 100));
const pct = Math.round(pctFloat);
const scaled = Math.min(Math.round((pctFloat * 100) / fillPercent), 100);

const quota = data.quota ?? {};
const quotaKeys = modelLower.includes("claude") || modelLower.includes("gpt")
  ? ["3p-5h", "3p-weekly"]
  : modelLower.includes("argon")
    ? ["gemini-5h", "gemini-argon-wtu-weekly"]
    : ["gemini-5h", "gemini-weekly"];

const rl = quotaInfo(quota, quotaKeys[0]);
const wk = quotaInfo(quota, quotaKeys[1]);

const branch = clean(data.vcs?.branch);
const dirty = data.vcs?.dirty ? "*" : "";
const state = clean(data.agent_state);
const parsedCols = Math.floor(Number(data.terminal_width) || 0);
const cols = parsedCols > 0 ? parsedCols : DEFAULT_TERMINAL_WIDTH;

if (mode !== "--weekly") {
  writeFileQuiet(path.join(TMP_DIR, `statusline_agy_${sessionId}.json`), rawText);
}

const agent = (clean(String(data.agent?.name ?? "").trim()) || process.env.CAROL_ROLE || "DEFAULT").toUpperCase();
const roleBg = ROLE_BG[agent] ?? ROLE_BG.DEFAULT;
const roleStr = `${roleBg}${BOLD} ${agent} ${RESET}`;
const roleW = agent.length + 2;

const ctxColor = thresholdColor(scaled);
const ctxEmoji = ctxEmojiFor(scaled);
const ctxBar = buildBar(scaled, ctxColor);
const pctStr = String(pct);
const ctxStr = `${ctxEmoji}${ctxBar} ${DIM}${pctStr}%${RESET}`;
const ctxW = 2 + SEGMENTS + 1 + pctStr.length + 1;

const rlQ = renderQuota("🕔", rl);

if (mode === "--weekly" && wk.has && wk.sec > 0 && snapshot !== null) {
  wk.sec -= Math.floor((Date.now() - snapshot.mtimeMs) / 1000);
  if (wk.sec <= 0) wk.has = false;
}

const wkQ = renderQuota("📅", wk);

if (mode === "--weekly") {
  process.stdout.write(`${wkQ.full}\n`);
  process.exit(0);
}

let cacheFull = "";
let cacheFullW = 0;
let cacheShort = "";
let cacheShortW = 0;
if (cacheHit !== null) {
  const nowSec = Math.floor(Date.now() / 1000);
  const totalActivity = String(totalTokens + totalOut);
  const cacheStateFile = path.join(TMP_DIR, `cache_agy_${sessionId}.state`);
  let prevActivity = "";
  let prevEpoch = 0;
  try {
    const parts = fs.readFileSync(cacheStateFile, "utf8").trim().split(/\s+/);
    prevActivity = parts[0] ?? "";
    prevEpoch = Number(parts[1]) || 0;
  } catch {}

  let idleSec = 0;
  if (totalActivity !== prevActivity || prevEpoch <= 0) {
    writeFileQuiet(cacheStateFile, `${totalActivity} ${nowSec}\n`);
  } else {
    idleSec = Math.max(0, nowSec - prevEpoch);
  }

  const cacheClr = cacheHit >= CACHE_HIT_GOOD
    ? COLOR_LOW
    : cacheHit >= CACHE_HIT_WARN
      ? COLOR_HIGH
      : COLOR_CRIT;
  const hitStr = String(cacheHit);
  cacheShort = `  ${DIM}⚡${RESET}${cacheClr}${hitStr}%${RESET}`;
  cacheShortW = 2 + 2 + hitStr.length + 1;

  let idlePart = "";
  let idleW = 0;
  if (idleSec >= 60) {
    const eta = fmtEta(idleSec);
    const idleClr = idleSec >= CACHE_COLD_SECONDS
      ? COLOR_CRIT
      : idleSec >= CACHE_CLIFF_SECONDS
        ? COLOR_HIGH
        : DIM;
    idlePart = ` ${idleClr}${eta}${RESET}`;
    idleW = 1 + eta.length;
  }
  cacheFull = `${cacheShort}${idlePart}`;
  cacheFullW = cacheShortW + idleW;
}

const gitStr = branch ? `  ${GIT}\ue0a0 ${branch}${dirty}${RESET}` : "";
const gitW = branch ? 4 + branch.length + dirty.length : 0;

const showState = Boolean(state && state !== "idle");
const stateStr = showState ? `  ${DIM}[${state}]${RESET}` : "";
const stateW = showState ? 4 + state.length : 0;

const verStr = `${LABEL}◈ CAROL v${carolVersion}${RESET}`;
const verW = 9 + carolVersion.length;

const modelStr = model ? `  ${DIM}${model}${RESET}` : "";
const modelW = model ? 2 + model.length : 0;

const t1W = roleW + 2 + ctxW;
const t2W = t1W + rlQ.shortW + wkQ.shortW + cacheShortW;
const t3W = t1W + rlQ.fullW + wkQ.fullW + cacheFullW;
const t4W = verW + 2 + roleW + modelW + gitW + stateW + 2 + ctxW + rlQ.fullW + wkQ.fullW + cacheFullW;

let out;
if (cols >= t4W) {
  out = `${verStr}  ${roleStr}${modelStr}${gitStr}${stateStr}  ${ctxStr}${rlQ.full}${wkQ.full}${cacheFull}`;
} else if (cols >= t3W) {
  out = `${roleStr}  ${ctxStr}${rlQ.full}${wkQ.full}${cacheFull}`;
} else if (cols >= t2W) {
  out = `${roleStr}  ${ctxStr}${rlQ.short}${wkQ.short}${cacheShort}`;
} else {
  out = `${roleStr}  ${ctxStr}`;
}

process.stdout.write(`${out}\n`);
