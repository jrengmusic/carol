import fs from "node:fs";
import path from "node:path";

export const SEGMENTS = 10;
export const DEFAULT_TERMINAL_WIDTH = 120;

export const RESET = "\x1b[0m";
export const BOLD = "\x1b[1m";
export const BG_DARK = "\x1b[48;5;236m";
export const DIM = "\x1b[38;2;51;83;91m";
export const LABEL = "\x1b[38;2;105;157;170m";
export const GIT = "\x1b[38;2;140;100;180m";

export const COLOR_LOW = "\x1b[38;2;51;83;91m";
export const COLOR_MED = "\x1b[38;2;0;150;160m";
export const COLOR_HIGH = "\x1b[38;2;200;120;50m";
export const COLOR_CRIT = "\x1b[38;2;252;112;76m";

export const ROLE_BG = {
  ORACLE: "\x1b[48;2;217;119;41m\x1b[38;2;9;13;18m",
  CONDUCTOR: "\x1b[48;2;0;200;216m\x1b[38;2;9;13;18m",
  MACHINIST: "\x1b[48;2;160;160;160m\x1b[38;2;9;13;18m",
  ENGINEER: "\x1b[48;2;40;120;220m\x1b[38;2;9;13;18m",
  DEFAULT: "\x1b[48;2;78;140;147m\x1b[38;2;9;13;18m",
};

export function thresholdColor(used) {
  if (used >= 75) return COLOR_CRIT;
  if (used >= 50) return COLOR_HIGH;
  if (used >= 25) return COLOR_MED;
  return COLOR_LOW;
}

export function ctxEmojiFor(used) {
  if (used >= 75) return "🥵";
  if (used >= 50) return "😟";
  if (used >= 25) return "😐";
  return "😊";
}

export function buildBar(used, color, segments = SEGMENTS) {
  const filled = Math.max(0, Math.min(segments, Math.floor((used * segments) / 100)));
  let cells = "";
  for (let i = 0; i < segments; i++) {
    cells += i < filled ? `${color}${BOLD}█` : " ";
  }
  return `${BG_DARK}${cells}${RESET}`;
}

export function fmtEta(sec) {
  if (sec <= 0) return "";
  const days = Math.floor(sec / 86400);
  const rem = sec % 86400;
  const hours = Math.floor(rem / 3600);
  const mins = Math.floor((rem % 3600) / 60);
  if (days > 0) return `${days}d${String(hours).padStart(2, "0")}h`;
  if (hours > 0) return `${hours}h${String(mins).padStart(2, "0")}m`;
  return `${mins}m`;
}

export function clean(value) {
  return String(value ?? "").replace(/[\r\n]/g, "");
}

export function readCarolVersion(carolRoot, fallback) {
  try {
    const text = fs.readFileSync(path.join(carolRoot, "VERSION"), "utf8").replace(/\s+/g, "");
    return text || fallback;
  } catch {
    return fallback;
  }
}

export function findNewestSnapshot(tmpDir, prefix) {
  try {
    let best = null;
    for (const name of fs.readdirSync(tmpDir)) {
      if (name.startsWith(prefix) && name.endsWith(".json")) {
        const fullPath = path.join(tmpDir, name);
        const stat = fs.statSync(fullPath);
        if (best === null || stat.mtimeMs > best.mtimeMs) {
          best = { path: fullPath, mtimeMs: stat.mtimeMs };
        }
      }
    }
    if (best === null) return null;
    return { ...best, text: fs.readFileSync(best.path, "utf8") };
  } catch {
    return null;
  }
}

export function readStdinSync() {
  try {
    return fs.readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

export function parseJsonSafe(text) {
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeFileQuiet(filePath, content) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, "utf8");
  } catch {}
}
