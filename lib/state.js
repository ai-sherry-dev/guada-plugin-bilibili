/**
 * 关注列表与观看历史的持久化。
 *
 * 写入 getDataDir()/state.json：原子写、权限 0600、历史最多 200 条。
 * 播放进度属于纯 UI 状态，由前端 localStorage 保存。
 */
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const HISTORY_LIMIT = 200;

function normalizeFollow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const mid = Number(raw.mid);
  if (!Number.isFinite(mid) || mid <= 0) return null;
  return {
    mid,
    name: String(raw.name || '').slice(0, 120),
    face: String(raw.face || '').slice(0, 2000),
    latest_bvid: String(raw.latest_bvid || '').slice(0, 32),
  };
}

function normalizeHistory(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const bvid = String(raw.bvid || '').trim();
  const aid = Number(raw.aid) || 0;
  if (!bvid && !aid) return null;
  return {
    bvid,
    aid,
    title: String(raw.title || '').slice(0, 300),
    pic: String(raw.pic || '').slice(0, 2000),
    author: String(raw.author || '').slice(0, 120),
    duration: Math.max(0, Number(raw.duration) || 0),
    at: Number(raw.at) || Date.now(),
  };
}

function defaultState() {
  return { follows: {}, history: [] };
}

function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const follows = {};
  if (raw.follows && typeof raw.follows === 'object') {
    for (const item of Object.values(raw.follows)) {
      const follow = normalizeFollow(item);
      if (follow) follows[String(follow.mid)] = follow;
    }
  }
  const history = [];
  const seen = new Set();
  for (const item of Array.isArray(raw.history) ? raw.history : []) {
    const entry = normalizeHistory(item);
    if (!entry) continue;
    const key = entry.bvid || `av${entry.aid}`;
    if (seen.has(key)) continue;
    seen.add(key);
    history.push(entry);
    if (history.length >= HISTORY_LIMIT) break;
  }
  return { follows, history };
}

function statePath(dataDir) {
  return path.join(dataDir, 'state.json');
}

async function loadState(dataDir) {
  try {
    const text = await fs.readFile(statePath(dataDir), 'utf-8');
    return normalizeState(JSON.parse(text));
  } catch {
    return defaultState();
  }
}

async function saveState(dataDir, state) {
  const normalized = normalizeState(state);
  await fs.mkdir(dataDir, { recursive: true });
  const target = statePath(dataDir);
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(normalized, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  try {
    await fs.rename(tmp, target);
  } catch {
    await fs.rm(target, { force: true });
    await fs.rename(tmp, target);
  }
  return normalized;
}

function upsertFollow(state, raw) {
  const follow = normalizeFollow(raw);
  if (!follow) throw new Error('关注信息不完整');
  state.follows[String(follow.mid)] = follow;
  return follow;
}

function removeFollow(state, mid) {
  const key = String(Number(mid) || 0);
  const existed = Boolean(state.follows[key]);
  delete state.follows[key];
  return existed;
}

function addHistory(state, raw) {
  const entry = normalizeHistory({ ...raw, at: Date.now() });
  if (!entry) throw new Error('历史记录缺少视频标识');
  const key = entry.bvid || `av${entry.aid}`;
  state.history = [entry, ...state.history.filter((item) => (item.bvid || `av${item.aid}`) !== key)].slice(
    0,
    HISTORY_LIMIT,
  );
  return entry;
}

module.exports = {
  HISTORY_LIMIT,
  addHistory,
  defaultState,
  loadState,
  normalizeFollow,
  normalizeHistory,
  normalizeState,
  removeFollow,
  saveState,
  upsertFollow,
};
