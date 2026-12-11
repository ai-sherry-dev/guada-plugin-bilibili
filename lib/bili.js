/**
 * 哔哩哔哩公开 Web API 客户端。
 *
 * 只用公开接口（热门、排行、搜索、视频详情），不涉及账号登录。
 * 所有请求带浏览器 UA / Referer，失败时刷新一次首页 Cookie 后重试。
 */
'use strict';

const { getJson, request } = require('./http');
const { normalizeImageUrl } = require('./allowlist');

const API_ROOT = 'https://api.bilibili.com';
const CACHE_TTL = 90_000;
const CACHE_LIMIT = 80;

function stripTags(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseDuration(value) {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.max(0, value) : 0;
  const text = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(text)) return Math.max(0, Math.floor(Number(text)));
  const match = text.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (!match) return 0;
  const hasHours = match[3] !== undefined;
  const hours = hasHours ? Number(match[1]) : 0;
  const minutes = hasHours ? Number(match[2]) : Number(match[1]);
  const seconds = hasHours ? Number(match[3]) : Number(match[2]);
  return Math.max(0, hours * 3600 + minutes * 60 + seconds);
}

function parseCount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  const text = String(value || '').trim();
  if (!text || text === '-') return 0;
  const match = text.match(/^([\d.]+)\s*([万亿])?/);
  if (!match) return 0;
  const base = Number(match[1]);
  if (!Number.isFinite(base)) return 0;
  const unit = match[2] === '亿' ? 100000000 : match[2] === '万' ? 10000 : 1;
  return Math.max(0, Math.floor(base * unit));
}

function normalizeVideo(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const bvid = String(raw.bvid || '').trim();
  const aid = Number(raw.aid) || 0;
  if (!bvid && !aid) return null;
  const owner = raw.owner || {};
  const stat = raw.stat || {};
  return {
    bvid,
    aid,
    title: stripTags(raw.title) || '未命名视频',
    pic: normalizeImageUrl(raw.pic || raw.cover || ''),
    duration: parseDuration(raw.duration),
    author: String(owner.name || raw.author || '').trim(),
    mid: Number(owner.mid || raw.mid) || 0,
    face: normalizeImageUrl(owner.face || raw.upic || ''),
    play: parseCount(stat.view ?? raw.play),
    danmaku: parseCount(stat.danmaku ?? raw.video_review ?? raw.danmaku),
    pubdate: Math.max(0, Number(raw.pubdate) || 0),
  };
}

function mergeCookies(existing, setCookies) {
  const map = new Map();
  const put = (pair) => {
    const text = String(pair || '').trim();
    if (!text) return;
    const eq = text.indexOf('=');
    if (eq <= 0) return;
    const key = text.slice(0, eq).trim();
    const value = text.slice(eq + 1).trim();
    if (!key) return;
    if (!value) map.delete(key);
    else map.set(key, value);
  };
  for (const part of String(existing || '').split(';')) put(part);
  for (const raw of setCookies || []) {
    const first = String(raw || '').split(';')[0];
    put(first);
    const lower = String(raw || '').toLowerCase();
    const key = first.split('=')[0].trim();
    if (key && (lower.includes('max-age=0') || lower.includes('expires=thu, 01 jan 1970'))) {
      map.delete(key);
    }
  }
  return Array.from(map.entries())
    .map(([key, value]) => `${key}=${value}`)
    .join('; ');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class BiliClient {
  constructor({ logger = console } = {}) {
    this.logger = logger;
    this.cookie = '';
    this.cache = new Map();
  }

  headers() {
    const headers = {};
    if (this.cookie) headers.Cookie = this.cookie;
    return headers;
  }

  async refreshCookies() {
    try {
      const res = await request('https://www.bilibili.com/', { timeoutMs: 10_000 });
      const next = mergeCookies(this.cookie, res.setCookies);
      if (next) this.cookie = next;
    } catch (error) {
      this.logger?.warn?.('[bilibili] cookie refresh failed:', error?.message || error);
    }
  }

  cacheGet(key) {
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.data;
    if (hit) this.cache.delete(key);
    return null;
  }

  cacheSet(key, data) {
    this.cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL });
    if (this.cache.size > CACHE_LIMIT) {
      const first = this.cache.keys().next().value;
      if (first !== undefined) this.cache.delete(first);
    }
  }

  async fetchJson(path) {
    const url = path.startsWith('http') ? path : `${API_ROOT}${path}`;
    const cached = this.cacheGet(url);
    if (cached) return cached;

    let lastError;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const json = await getJson(url, { headers: this.headers() });
        this.cacheSet(url, json);
        return json;
      } catch (error) {
        lastError = error;
        if (attempt === 0) {
          await sleep(400);
          await this.refreshCookies();
        }
      }
    }
    throw lastError || new Error('哔哩哔哩接口请求失败');
  }

  async popular(page = 1) {
    const pn = Math.min(50, Math.max(1, Number(page) || 1));
    const json = await this.fetchJson(`/x/web-interface/popular?ps=20&pn=${pn}`);
    return (json.data?.list || []).map(normalizeVideo).filter(Boolean);
  }

  async ranking(rid = 0) {
    const json = await this.fetchJson(
      `/x/web-interface/ranking/v2?rid=${Number(rid) || 0}&type=all`,
    );
    return (json.data?.list || []).map(normalizeVideo).filter(Boolean);
  }

  async searchVideos(keyword, page = 1) {
    const text = String(keyword || '').trim();
    if (!text) return [];
    const pn = Math.min(50, Math.max(1, Number(page) || 1));
    const json = await this.fetchJson(
      `/x/web-interface/search/type?search_type=video&page=${pn}&keyword=${encodeURIComponent(text)}`,
    );
    return (json.data?.result || []).map(normalizeVideo).filter(Boolean);
  }

  async upperVideos(mid, name, page = 1) {
    const ownerId = Number(mid) || 0;
    const keyword = String(name || '').trim() || String(ownerId);
    const list = await this.searchVideos(keyword, page);
    if (!ownerId) return list;
    const own = list.filter((item) => item.mid === ownerId);
    return own.length > 0 ? own : list;
  }

  async view(idOrAid) {
    const query = String(idOrAid).startsWith('BV')
      ? `bvid=${encodeURIComponent(idOrAid)}`
      : `aid=${Number(idOrAid) || 0}`;
    const json = await this.fetchJson(`/x/web-interface/view?${query}`);
    return normalizeVideo(json.data);
  }

  async resolveInput(input) {
    const text = String(input || '').trim();
    if (!text) throw new Error('请输入 BV/av 号或链接');
    const bvMatch = text.match(/BV[0-9A-Za-z]{10}/i);
    const avMatch = text.match(/av(\d+)/i);
    if (bvMatch) {
      const bvid = bvMatch[0].toUpperCase();
      try {
        const video = await this.view(bvid);
        if (video) return video;
      } catch {
        /* 视频详情失败时仍允许直接播放 */
      }
      return {
        bvid,
        aid: 0,
        title: bvid,
        pic: '',
        duration: 0,
        author: '',
        mid: 0,
        face: '',
        play: 0,
        danmaku: 0,
        pubdate: 0,
      };
    }
    if (avMatch) {
      const aid = Number(avMatch[1]);
      try {
        const video = await this.view(aid);
        if (video) return video;
      } catch {
        /* ignore */
      }
      return {
        bvid: '',
        aid,
        title: `av${aid}`,
        pic: '',
        duration: 0,
        author: '',
        mid: 0,
        face: '',
        play: 0,
        danmaku: 0,
        pubdate: 0,
      };
    }
    throw new Error('无法识别 BV/av 号或视频链接');
  }
}

module.exports = {
  BiliClient,
  mergeCookies,
  normalizeVideo,
  parseCount,
  parseDuration,
  stripTags,
};
