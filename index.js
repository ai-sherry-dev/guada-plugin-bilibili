/**
 * 哔哩哔哩浮窗 — 后端半身。
 *
 * onLoad 只注册 RPC / 图片代理 / overlay slot；状态读取与 Cookie 初始化放 onStart。
 */
'use strict';

const path = require('node:path');

try {
  const pluginRoot = `${__dirname}${path.sep}`;
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(pluginRoot)) delete require.cache[key];
  }
} catch {
  /* 清理失败不影响加载 */
}

const { BiliClient } = require('./lib/bili');
const { addHistory, loadState, removeFollow, saveState, upsertFollow } = require('./lib/state');
const { assertAllowedUrl, normalizeImageUrl } = require('./lib/allowlist');
const { request } = require('./lib/http');

const PLUGIN_ID = 'bilibili';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function sendJson(res, status, payload) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

class BilibiliPlugin {
  constructor() {
    this.manifest = {
      id: PLUGIN_ID,
      name: '哔哩哔哩',
      version: '0.1.0',
      description: '哔哩哔哩浮窗：推荐/热门/排行/搜索/关注 UP/观看历史',
      category: 'user',
      apiVersion: 4,
    };
    this.api = null;
    this.client = null;
    this.dataDir = '';
    this.state = null;
  }

  async onLoad(api) {
    this.api = api;
    this.client = new BiliClient({ logger: console });
    this.registerRpc(api);
    this.registerRoutes(api);
    api.registerSlot({
      name: 'overlay',
      component: 'BilibiliOverlay',
      mode: 'single',
      order: 140,
      loadMode: 'immediate',
      meta: { label: '哔哩哔哩' },
    });
  }

  async onStart() {
    if (!this.api) return;
    this.dataDir = this.api.getDataDir();
    this.state = await loadState(this.dataDir);
    void this.client.refreshCookies();
  }

  async onStop() {
    this.client?.cache?.clear();
  }

  async onUnload() {
    await this.persist();
    this.client?.cache?.clear();
  }

  async persist() {
    if (!this.dataDir || !this.state) return;
    this.state = await saveState(this.dataDir, this.state);
  }

  requireState() {
    if (!this.state) throw new Error('插件尚未启动');
    return this.state;
  }

  registerRpc(api) {
    const self = this;

    api.registerRpc({
      feed: async (args) => {
        const kind = String(args?.kind || 'hot');
        const pn = Math.max(1, Number(args?.pn) || 1);
        if (kind === 'hot' || kind === 'pick') {
          return { list: await self.client.popular(pn), done: false };
        }
        if (kind === 'rank') {
          return { list: await self.client.ranking(Number(args?.rid) || 0), done: true };
        }
        if (kind === 'search') {
          return {
            list: await self.client.searchVideos(String(args?.keyword || ''), pn),
            done: false,
          };
        }
        if (kind === 'upper') {
          return {
            list: await self.client.upperVideos(args?.mid, args?.name, pn),
            done: false,
          };
        }
        throw new Error(`未知频道: ${kind}`);
      },

      search: async (args) => ({
        list: await self.client.searchVideos(String(args?.keyword || ''), Number(args?.page) || 1),
      }),

      resolve: async (args) => self.client.resolveInput(args?.input),

      follows_list: async () => {
        const state = self.requireState();
        return { follows: Object.values(state.follows) };
      },

      follow_add: async (args) => {
        const state = self.requireState();
        const follow = upsertFollow(state, args);
        await self.persist();
        return { ok: true, follow };
      },

      follow_remove: async (args) => {
        const state = self.requireState();
        const existed = removeFollow(state, args?.mid);
        await self.persist();
        return { ok: existed };
      },

      history_list: async () => {
        const state = self.requireState();
        return { history: state.history };
      },

      history_add: async (args) => {
        const state = self.requireState();
        const entry = addHistory(state, args);
        await self.persist();
        return { ok: true, entry };
      },

      history_clear: async () => {
        const state = self.requireState();
        state.history = [];
        await self.persist();
        return { ok: true };
      },
    });
  }

  registerRoutes(api) {
    const self = this;
    api.registerRoute({
      method: 'GET',
      path: 'image',
      handler: (req, res, ctx) => self.handleImage(req, res, ctx),
    });
  }

  async handleImage(req, res, ctx) {
    try {
      const raw = normalizeImageUrl(ctx.query?.url);
      if (!raw) return sendJson(res, 400, { error: '缺少图片地址' });
      const target = assertAllowedUrl(raw);
      const upstream = await request(target.href, { timeoutMs: 15_000 });
      if (upstream.status >= 400) {
        return sendJson(res, 502, { error: `图片 HTTP ${upstream.status}` });
      }
      const type = String(upstream.headers.get('content-type') || '');
      if (!type.toLowerCase().startsWith('image/')) {
        return sendJson(res, 415, { error: '上游返回的不是图片' });
      }
      if (upstream.buffer.length > MAX_IMAGE_BYTES) {
        return sendJson(res, 413, { error: '图片过大' });
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', type);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.end(upstream.buffer);
    } catch (error) {
      sendJson(res, 400, { error: String(error?.message || error) });
    }
  }
}

module.exports = BilibiliPlugin;
module.exports.default = BilibiliPlugin;
module.exports.BilibiliPlugin = BilibiliPlugin;
