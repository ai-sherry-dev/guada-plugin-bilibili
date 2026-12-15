/* 哔哩哔哩浮窗 — GuaDa 插件前端（IIFE，无构建）
 *
 * 挂载点：overlay slot（宿主 GlobalPluginOverlay）
 * 共享依赖：window.__GuaDaShared__.vue / pluginApi
 * 关注与历史由后端 state.json 保存；窗口布局、播放进度、搜索历史存 localStorage。
 */
(function () {
  'use strict';

  const shared = window.__GuaDaShared__;
  if (!shared || !shared.vue) {
    console.error('[bilibili] __GuaDaShared__.vue is missing');
    return;
  }

  const { h, ref, reactive, computed, watch, onMounted, onUnmounted, nextTick } = shared.vue;

  const PLUGIN_ID = 'bilibili';
  const STATE_KEY = 'gdbili:state:v1';
  const PROGRESS_KEY = 'gdbili:progress:v1';
  const SEARCH_KEY = 'gdbili:search:v1';

  const BILI_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
  const DEFAULT_W = 420;
  const DEFAULT_H = 640;
  const MIN_W = 360;
  const MIN_H = 420;
  const MINI_W = 300;
  const MINI_H = 180;
  const VIDEO_MIN_W = 520;
  const VIDEO_MIN_H = 340;

  const REC_TOPICS = [
    '音乐', '游戏', '美食', '科技', '数码', '汽车', '舞蹈', '时尚', '生活', '影视',
    '鬼畜', '搞笑', '知识', '学习', '健身', '旅行', '萌宠', '动漫', '电竞', '手工',
    '摄影', '运动', '历史', '军事', '财经', '校园', '职场', '家居', '户外', '绘画',
    '编程', '人工智能', '电影解说', '纪录片', '体育', '桌游',
  ];
  const AI_TOPICS = [
    'AI绘画', 'AI编程', '大模型', '机器学习', '深度学习', 'AI视频', '数字人', 'AIGC',
    '神经网络', 'ChatGPT', 'AI音乐', 'AI工具',
  ];
  const RANK_REGIONS = [
    { id: 0, name: '全站' },
    { id: 1, name: '动画' },
    { id: 3, name: '音乐' },
    { id: 4, name: '游戏' },
    { id: 5, name: '娱乐' },
    { id: 36, name: '科技' },
    { id: 188, name: '数码' },
    { id: 211, name: '美食' },
    { id: 217, name: '动物' },
  ];

  const ICONS = {
    play: 'M8 5v14l11-7z',
    search: 'M10 4a6 6 0 1 0 3.5 10.9l4.3 4.3 1.4-1.4-4.3-4.3A6 6 0 0 0 10 4zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
    back: 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z',
    history: 'M12 3a9 9 0 1 0 8.5 12h-2.1A7 7 0 1 1 12 5c1.9 0 3.6.8 4.9 2H13v2h6V3h-2v2.3A8.9 8.9 0 0 0 12 3zm-1 4v6l5 3 .8-1.6-4.3-2.5V7h-1.5z',
    help: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm.1 15.5a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4zm1.7-5.1c-.8.6-1.1 1-1.1 1.9h-1.8c0-1.4.5-2.1 1.5-2.8.8-.6 1.1-.9 1.1-1.7 0-.7-.5-1.2-1.3-1.2-.8 0-1.3.4-1.6 1.2L8.9 9c.5-1.4 1.7-2.2 3.3-2.2 1.9 0 3.1 1 3.1 2.6 0 1.3-.6 2-1.5 2.6z',
    minimize: 'M5 11h14v2H5z',
    close: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
    prev: 'M6 6h2v12H6zm3.5 6L18 6v12z',
    next: 'M16 6h2v12h-2zM14.5 12L6 6v12z',
    expand: 'M4 4h6v2H6v4H4V4zm10 0h6v6h-2V6h-4V4zM4 14h2v4h4v2H4v-6zm14 0h2v6h-6v-2h4v-4z',
    compress: 'M9 4v5H4V7h3V4h2zm6 0h2v3h3v2h-5V4zM4 15h5v5H7v-3H4v-2zm11 0h5v2h-3v3h-2v-5z',
    heart: 'M12 21s-7.5-4.6-9.3-9A5.3 5.3 0 0 1 12 6.3 5.3 5.3 0 0 1 21.3 12C19.5 16.4 12 21 12 21z',
    star: 'M12 3.5 14.7 9l6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.9 9.3 9 12 3.5z',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4 0-7 2-7 4.5V20h14v-1.5C19 16 16 14 12 14z',
  };

  function icon(name, size) {
    return h(
      'svg',
      {
        width: size || 16,
        height: size || 16,
        viewBox: '0 0 24 24',
        fill: 'currentColor',
        'aria-hidden': 'true',
      },
      [h('path', { d: ICONS[name] || ICONS.play })],
    );
  }

  function loadLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch {
      /* ignore */
    }
    return fallback;
  }

  function saveLS(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  }

  function parseDuration(value) {
    if (value === undefined || value === null || value === '') return 0;
    if (typeof value === 'number') return Number.isFinite(value) ? Math.max(0, value) : 0;
    const text = String(value).trim();
    if (/^\d+(\.\d+)?$/.test(text)) return Math.max(0, Math.floor(Number(text)));
    const match = text.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
    if (!match) return 0;
    const hasHours = match[3] !== undefined;
    return hasHours
      ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
      : Number(match[1]) * 60 + Number(match[2]);
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function formatCount(value) {
    const n = Number(value) || 0;
    if (n >= 100000000) return `${(n / 100000000).toFixed(1)}亿`;
    if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
    return String(n);
  }

  function formatAgo(ts) {
    const time = Number(ts) || 0;
    if (!time) return '';
    const diff = Math.floor(Date.now() / 1000 - time);
    if (diff < 60) return '刚刚';
    if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}小时前`;
    if (diff < 86400 * 30) return `${Math.floor(diff / 86400)}天前`;
    const date = new Date(time * 1000);
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }

  function videoKey(item) {
    if (!item) return '';
    return item.bvid || `av${item.aid}`;
  }

  function topReserve() {
    const api = window.electronAPI;
    if (!api) return 0;
    return api.platform === 'darwin' ? 40 : 36;
  }

  const CSS = `
.gdbili-root { position: fixed; inset: 0; pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; font-size: 12px; color: var(--gd-color-text, #222); }
.gdbili-root button, .gdbili-root input, .gdbili-root select { font-family: inherit; }
.gdbili-ball { pointer-events: auto; position: absolute; width: 40px; height: 40px; border-radius: 50%; border: none; background: linear-gradient(135deg, #ff5f8f, #fb7299); color: #fff; display: flex; align-items: center; justify-content: center; cursor: grab; box-shadow: 0 5px 16px rgba(251,114,153,.42); z-index: 2147483000; user-select: none; touch-action: none; }
.gdbili-ball.pulse { animation: gdbili-pulse 1.6s ease-in-out infinite; }
.gdbili-ball:active { cursor: grabbing; }
@keyframes gdbili-pulse { 0%,100% { box-shadow: 0 0 0 4px rgba(251,114,153,.18) } 50% { box-shadow: 0 0 0 9px rgba(251,114,153,.4) } }
.gdbili-window { pointer-events: auto; position: absolute; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; background: var(--gd-color-overlay-bg, var(--gd-color-surface, #fff)); border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.24))); border-radius: 14px; box-shadow: 0 16px 44px rgba(0,0,0,.32); z-index: 2147482999; -webkit-app-region: no-drag; }
/* 最小化时移到屏外，而不是 visibility:hidden：
 * 隐藏的 <webview> 在 Electron 里会留下原生 guest 层，重启恢复后可能干扰宿主输入。
 * 移到屏外仍保留 guest 播放，同时不占宿主命中区域。 */
.gdbili-window.minimized { left: -10000px !important; top: 0 !important; visibility: visible !important; opacity: 0; pointer-events: none !important; }
.gdbili-window.mini { border-radius: 12px; }
.gdbili-header { display: flex; align-items: center; gap: 6px; padding: 8px 10px; flex: none; background: linear-gradient(120deg, #ff4f81, #fb7299 55%, #ff8fa8); color: #fff; cursor: move; user-select: none; touch-action: none; }
.gdbili-brand { font-weight: 800; font-size: 14px; letter-spacing: .3px; white-space: nowrap; }
.gdbili-search { flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px; }
.gdbili-input { flex: 1; min-width: 0; height: 26px; padding: 0 8px; border-radius: 7px; border: 1px solid rgba(255,255,255,.38); background: rgba(255,255,255,.92); color: #333; font-size: 11px; outline: none; }
.gdbili-hbtn { border: none; border-radius: 6px; height: 26px; padding: 0 7px; background: rgba(255,255,255,.18); color: #fff; font-size: 11px; cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; }
.gdbili-hbtn:hover { background: rgba(255,255,255,.3); }
.gdbili-hbtn.close:hover { background: rgba(0,0,0,.22); }
.gdbili-tabs { display: flex; flex: none; border-bottom: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.2))); background: var(--gd-color-surface-subtle, rgba(127,127,127,.06)); }
.gdbili-tab { flex: 1; height: 32px; border: none; border-bottom: 2px solid transparent; background: transparent; color: var(--gd-color-text-gray, #666); font-size: 11px; cursor: pointer; }
.gdbili-tab.on { color: #fb7299; border-bottom-color: #fb7299; font-weight: 700; }
.gdbili-chips { display: flex; gap: 5px; padding: 6px 8px; overflow-x: auto; flex: none; scrollbar-width: none; }
.gdbili-chips::-webkit-scrollbar { height: 0; }
.gdbili-chip { flex: none; border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.24))); border-radius: 999px; background: transparent; color: var(--gd-color-text-gray, #666); font-size: 10px; padding: 3px 9px; cursor: pointer; }
.gdbili-chip.on { background: rgba(251,114,153,.14); color: #fb7299; border-color: rgba(251,114,153,.46); }
.gdbili-opts { display: flex; align-items: center; gap: 12px; padding: 4px 10px 6px; flex: none; color: var(--gd-color-text-gray, #666); font-size: 10px; }
.gdbili-opt { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
.gdbili-toggle { width: 22px; height: 12px; border-radius: 999px; background: var(--gd-color-surface-border, rgba(127,127,127,.36)); position: relative; transition: background .15s; }
.gdbili-toggle::after { content: ''; position: absolute; width: 8px; height: 8px; border-radius: 50%; background: #fff; top: 2px; left: 2px; transition: left .15s; }
.gdbili-toggle.on { background: #fb7299; }
.gdbili-toggle.on::after { left: 12px; }
.gdbili-player { position: relative; flex: none; width: 100%; background: #000; overflow: hidden; }
.gdbili-player iframe { display: block; width: 100%; height: 100%; border: 0; }
/* Electron <webview> 的默认 display 是 flex；改成 block 会让 guest 视口高度退化成 150px，
 * 播放器只铺满顶部一条、下方留黑。这里必须保持 flex。 */
.gdbili-player webview { display: flex; width: 100%; height: 100%; border: 0; }
.gdbili-login { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.gdbili-login-head { display: flex; align-items: center; justify-content: space-between; padding: 8px 10px; border-bottom: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.2))); font-weight: 700; }
.gdbili-login-webview { flex: 1; width: 100%; min-height: 0; border: 0; }
.gdbili-login-hint { padding: 8px 10px; color: var(--gd-color-text-gray, #777); font-size: 10px; line-height: 1.6; border-top: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.18))); }
.gdbili-player.fill { flex: 1; min-height: 0; }
.gdbili-player.fullscreen { position: fixed !important; top: 0; left: 0; width: 100vw !important; height: 100vh !important; z-index: 2147483200; }
.gdbili-player-hint { display: flex; align-items: center; justify-content: center; height: 100%; color: rgba(255,255,255,.55); font-size: 12px; }
.gdbili-mini-ctrl { position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: center; gap: 4px; padding: 14px 8px 8px; background: linear-gradient(transparent, rgba(0,0,0,.62)); z-index: 2; }
.gdbili-mini-ctrl button { border: none; border-radius: 5px; background: rgba(255,255,255,.18); color: #fff; font-size: 10px; padding: 3px 6px; cursor: pointer; }
.gdbili-window.mini .gdbili-mini-ctrl { padding-right: 22px; }
.gdbili-mini-drag { position: absolute; top: 0; left: 0; right: 0; height: 18px; z-index: 4; cursor: move; touch-action: none; display: flex; align-items: center; justify-content: center; background: linear-gradient(rgba(0,0,0,.42), transparent); }
.gdbili-mini-drag::before { content: ''; width: 34px; height: 3px; border-radius: 2px; background: rgba(255,255,255,.72); }
.gdbili-dragbar { height: 18px; flex: none; cursor: move; background: linear-gradient(90deg, #ff4f81, #fb7299); display: flex; align-items: center; justify-content: center; }
.gdbili-dragbar::before { content: ''; width: 34px; height: 3px; border-radius: 2px; background: rgba(255,255,255,.65); }
.gdbili-nextrow { display: flex; align-items: center; gap: 8px; padding: 5px 10px; flex: none; border-bottom: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.18))); }
.gdbili-nextinfo { flex: 1; min-width: 0; color: var(--gd-color-text-gray, #777); font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gdbili-nextinfo b { color: var(--gd-color-text, #333); }
.gdbili-meta { display: flex; gap: 4px; flex: none; }
.gdbili-mbtn { border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.26))); border-radius: 6px; background: transparent; color: var(--gd-color-text-gray, #666); font-size: 10px; padding: 2px 6px; cursor: pointer; }
.gdbili-mbtn:hover { border-color: #fb7299; color: #fb7299; }
.gdbili-list { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; }
.gdbili-row { display: flex; align-items: center; gap: 8px; padding: 6px 9px; cursor: pointer; }
.gdbili-row:hover { background: var(--gd-color-surface-hover, rgba(127,127,127,.1)); }
.gdbili-row.cur { background: rgba(251,114,153,.1); }
.gdbili-cover { width: 84px; height: 52px; border-radius: 6px; object-fit: cover; flex: none; background: var(--gd-color-surface-subtle, rgba(127,127,127,.16)); }
.gdbili-cover-ph { display: flex; align-items: center; justify-content: center; color: var(--gd-color-text-gray, rgba(127,127,127,.5)); }
.gdbili-info { flex: 1; min-width: 0; }
.gdbili-title { color: var(--gd-color-text, #222); line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.gdbili-sub { margin-top: 3px; color: var(--gd-color-text-gray, #888); font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gdbili-side { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; color: var(--gd-color-text-gray, #888); font-size: 10px; }
.gdbili-follow { border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.26))); border-radius: 6px; background: transparent; color: var(--gd-color-text-gray, #666); font-size: 10px; padding: 2px 6px; cursor: pointer; }
.gdbili-follow.on { color: #fb7299; border-color: rgba(251,114,153,.42); background: rgba(251,114,153,.1); }
.gdbili-badge { display: inline-block; margin-left: 4px; padding: 0 4px; border-radius: 3px; background: rgba(127,127,127,.18); color: var(--gd-color-text-gray, #888); font-size: 9px; line-height: 14px; vertical-align: 1px; }
.gdbili-more { display: block; width: calc(100% - 18px); margin: 8px 9px 12px; height: 28px; border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.26))); border-radius: 7px; background: transparent; color: var(--gd-color-text-gray, #666); font-size: 11px; cursor: pointer; }
.gdbili-more:disabled { opacity: .5; cursor: default; }
.gdbili-empty { padding: 30px 16px; text-align: center; color: var(--gd-color-text-gray, #888); line-height: 1.8; }
.gdbili-loading { padding: 24px 16px; text-align: center; color: var(--gd-color-text-gray, #888); }
.gdbili-panel { flex: 1; min-height: 0; overflow-y: auto; padding: 10px; }
.gdbili-panel-title { display: flex; align-items: center; justify-content: space-between; font-weight: 700; margin-bottom: 8px; color: var(--gd-color-text, #222); }
.gdbili-panel-item { display: flex; gap: 8px; align-items: center; padding: 6px; border-radius: 8px; cursor: pointer; }
.gdbili-panel-item:hover { background: var(--gd-color-surface-hover, rgba(127,127,127,.1)); }
.gdbili-face { width: 34px; height: 34px; border-radius: 50%; object-fit: cover; flex: none; background: var(--gd-color-surface-subtle, rgba(127,127,127,.16)); }
.gdbili-panel-info { flex: 1; min-width: 0; }
.gdbili-panel-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gdbili-panel-sub { color: var(--gd-color-text-gray, #888); font-size: 10px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gdbili-btn { border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.26))); border-radius: 6px; background: transparent; color: var(--gd-color-text-gray, #666); font-size: 10px; padding: 3px 7px; cursor: pointer; }
.gdbili-btn:hover { border-color: #fb7299; color: #fb7299; }
.gdbili-help { padding: 14px; line-height: 1.9; color: var(--gd-color-text, #333); }
.gdbili-help h4 { margin: 0 0 8px; font-size: 13px; }
.gdbili-help .k { display: inline-block; min-width: 52px; padding: 0 5px; margin-right: 6px; border: 1px solid var(--gd-color-surface-border, rgba(127,127,127,.26)); border-radius: 4px; background: var(--gd-color-surface-subtle, rgba(127,127,127,.1)); text-align: center; font-family: ui-monospace, monospace; font-size: 10px; }
.gdbili-help .muted { color: var(--gd-color-text-gray, #888); font-size: 11px; }
.gdbili-resize { position: absolute; right: 0; bottom: 0; width: 20px; height: 20px; cursor: nwse-resize; z-index: 6; touch-action: none; }
.gdbili-resize::after { content: ''; position: absolute; right: 4px; bottom: 4px; width: 8px; height: 8px; border-right: 2px solid var(--gd-color-text-gray, #aaa); border-bottom: 2px solid var(--gd-color-text-gray, #aaa); }
.gdbili-toast { position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483300; max-width: 300px; padding: 6px 12px; border-radius: 8px; background: rgba(0,0,0,.78); color: #fff; font-size: 11px; text-align: center; pointer-events: none; }
`;

  const BilibiliOverlay = {
    name: 'BilibiliOverlay',
    props: {
      pluginId: { type: String, default: PLUGIN_ID },
      sessionId: { type: [String, Object], default: null },
      host: { type: Object, default: null },
    },
    setup(props) {
      const pid = computed(() => props.pluginId || PLUGIN_ID);

      // 桌面端才可能用 <webview>：它是独立的 guest 页面，登录页以 bilibili.com
      // 第一方运行，会把 Cookie 写进 Electron 默认 session，播放器 guest 共享。
      // 不再创建游离的 <webview> 探针：Electron 可能为它留下原生 guest 层。
      // GuaDa 主窗口已开启 webviewTag；桌面端直接使用 webview，网页端回退 iframe。
      const isDesktop = typeof window !== 'undefined' && !!window.electronAPI;
      const canWebview = isDesktop;

      function call(method, args) {
        if (props.host && typeof props.host.call === 'function') {
          return props.host.call(pid.value, method, args);
        }
        return shared.pluginApi.call(pid.value, method, args);
      }

      function apiUrl(path) {
        if (props.host && typeof props.host.url === 'function') {
          return props.host.url(pid.value, path);
        }
        const base = String(shared.pluginApi.baseURL || '/api/v1').replace(/\/$/, '');
        return `${base}/plugins/${pid.value}/http/${String(path).replace(/^\/+/, '')}`;
      }

      function imageUrl(url) {
        if (!url) return '';
        return apiUrl(`image?url=${encodeURIComponent(url)}`);
      }

      const saved = loadLS(STATE_KEY, {});
      const state = reactive({
        tab: 'rec',
        topic: '',
        region: 0,
        kw: '',
        page: 1,
        done: false,
        cur: null,
        autoplay: false,
        endMode: 'next',
        uiMode: 'normal',
        minimized: false,
        open: false,
        w: DEFAULT_W,
        h: DEFAULT_H,
        mw: MINI_W,
        mh: MINI_H,
        x: Math.max(280, Math.round(window.innerWidth * 0.18)),
        y: Math.max(topReserve() + 8, 56),
        bx: Math.max(8, window.innerWidth - 56),
        by: Math.max(topReserve() + 8, window.innerHeight - 120),
        followTab: 'follows',
        muted: false,
        startOffset: 0,
        ...saved,
        items: [],
        histView: false,
        helpView: false,
        loginOpen: false,
        fullscreen: false,
        silent: true,
      });

      const loading = ref(false);
      const error = ref('');
      const toast = ref(null);
      const follows = ref([]);
      const history = ref([]);
      const searchHist = ref(loadLS(SEARCH_KEY, []));
      const progress = ref(loadLS(PROGRESS_KEY, {}));
      const elapsed = ref(0);
      const seq = ref(0);
      const navStack = reactive([]);

      const inputEl = ref(null);
      const windowEl = ref(null);
      const playerEl = ref(null);
      const loginWebviewEl = ref(null);

      let styleEl = null;
      let stateTimer = null;
      let progressTimer = null;
      let endTimer = null;
      let toastTimer = null;
      let loginPollTimer = null;
      let playStartedAt = 0;
      let startOffset = 0;
      let gen = 0;
      let dragState = null;
      let resizeState = null;
      let ballDrag = null;
      let movedBall = false;

      const currentKey = computed(() => videoKey(state.cur));
      const current = computed(() => state.cur);
      const nextItem = computed(() => {
        if (!state.items.length) return null;
        const index = state.items.findIndex((item) => videoKey(item) === currentKey.value);
        if (index >= 0 && index + 1 < state.items.length) return state.items[index + 1];
        return null;
      });
      const chips = computed(() => (state.tab === 'rec' ? REC_TOPICS : state.tab === 'ai' ? AI_TOPICS : []));
      const hiddenMain = computed(
        () => state.uiMode !== 'normal' || state.histView || state.helpView,
      );
      const isFollowTab = computed(() => state.tab === 'follow');
      const historyKeys = computed(() => new Set(history.value.map((item) => videoKey(item))));

      function showToast(message) {
        toast.value = String(message || '');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          toast.value = null;
          toastTimer = null;
        }, 2400);
      }

      // ── 登录（桌面端 webview） ─────────────────────────────────────────────
      function stopLoginPoll() {
        if (loginPollTimer) {
          clearInterval(loginPollTimer);
          loginPollTimer = null;
        }
      }

      function startLoginPoll() {
        stopLoginPoll();
        loginPollTimer = setInterval(() => void checkLogin(false), 2000);
      }

      async function checkLogin(manual) {
        const guest = loginWebviewEl.value;
        if (!guest || typeof guest.executeJavaScript !== 'function') {
          if (manual) showToast('登录页尚未就绪');
          return false;
        }
        try {
          const raw = await guest.executeJavaScript(
            "fetch('https://api.bilibili.com/x/web-interface/nav',{credentials:'include'})" +
              ".then(r=>r.json()).then(j=>JSON.stringify({isLogin:!!(j&&j.data&&j.data.isLogin),uname:(j&&j.data&&j.data.uname)||''}))",
            true,
          );
          const info = JSON.parse(String(raw || '{}'));
          if (info.isLogin) {
            stopLoginPoll();
            state.loginOpen = false;
            seq.value += 1;
            showToast(info.uname ? `已登录：${info.uname}` : '登录成功');
            saveStateSoon();
            return true;
          }
          if (manual) showToast('尚未检测到登录，请先扫码');
        } catch {
          if (manual) showToast('登录状态检测失败，请稍后重试');
        }
        return false;
      }

      function openLogin() {
        if (!canWebview) {
          showToast('登录需要 GuaDa 桌面版；网页版无法共享站点登录态');
          return;
        }
        state.uiMode = 'normal';
        state.open = true;
        state.minimized = false;
        state.fullscreen = false;
        state.histView = false;
        state.helpView = false;
        state.loginOpen = true;
        nextTick(() => {
          clampWindow();
          startLoginPoll();
        });
        saveStateSoon();
      }

      function finishLogin() {
        void checkLogin(true).then((ok) => {
          if (!ok) {
            // 用户可能已经登录但接口暂时不可用：关闭面板并刷新播放器
            state.loginOpen = false;
            stopLoginPoll();
            seq.value += 1;
          }
        });
      }

      function closeLogin() {
        stopLoginPoll();
        state.loginOpen = false;
      }

      function topY() {
        return topReserve() + 8;
      }

      function clampWindow() {
        const width = state.uiMode === 'mini' ? state.mw : state.uiMode === 'video' ? Math.max(VIDEO_MIN_W, state.w) : state.w;
        const height = state.uiMode === 'mini' ? state.mh : state.uiMode === 'video' ? Math.max(VIDEO_MIN_H, state.h) : state.h;
        state.x = Math.max(8, Math.min(state.x, window.innerWidth - width - 8));
        state.y = Math.max(topY(), Math.min(state.y, window.innerHeight - height - 8));
      }

      function clampBall() {
        state.bx = Math.max(8, Math.min(state.bx, window.innerWidth - 48));
        state.by = Math.max(topY(), Math.min(state.by, window.innerHeight - 48));
      }

      function defaultWindow() {
        return {
          x: Math.max(8, window.innerWidth - DEFAULT_W - 28),
          y: Math.max(topY(), 56),
        };
      }

      function defaultBall() {
        return { bx: window.innerWidth - 56, by: window.innerHeight - 56 };
      }

      if (!Number.isFinite(state.x) || !Number.isFinite(state.y)) {
        Object.assign(state, defaultWindow());
      }
      if (!Number.isFinite(state.bx) || !Number.isFinite(state.by)) {
        Object.assign(state, defaultBall());
      }
      if (!Number.isFinite(state.mw) || state.mw < 240) state.mw = MINI_W;
      if (!Number.isFinite(state.mh) || state.mh < 135) state.mh = MINI_H;
      if (!Number.isFinite(state.w) || state.w < MIN_W) state.w = DEFAULT_W;
      if (!Number.isFinite(state.h) || state.h < MIN_H) state.h = DEFAULT_H;
      state.items = [];
      state.histView = false;
      state.helpView = false;
      state.fullscreen = false;
      state.silent = true;
      // 重启后绝不恢复“最小化”状态：旧版本会把隐藏的 webview 一起恢复出来，
      // 在 Electron 里留下原生 guest 层，可能造成宿主输入事件被重放。
      state.minimized = false;
      state.open = false;
      clampWindow();
      clampBall();

      function saveStateSoon() {
        if (stateTimer) clearTimeout(stateTimer);
        stateTimer = setTimeout(saveStateNow, 400);
      }

      function saveStateNow() {
        if (stateTimer) {
          clearTimeout(stateTimer);
          stateTimer = null;
        }
        saveLS(STATE_KEY, {
          tab: state.tab,
          topic: state.topic,
          region: state.region,
          kw: state.kw,
          autoplay: state.autoplay,
          endMode: state.endMode,
          uiMode: state.uiMode,
          minimized: state.minimized,
          w: state.w,
          h: state.h,
          mw: state.mw,
          mh: state.mh,
          x: state.x,
          y: state.y,
          bx: state.bx,
          by: state.by,
          followTab: state.followTab,
          cur: state.cur,
        });
      }

      function saveProgress() {
        saveLS(PROGRESS_KEY, progress.value);
      }

      function setProgress(key, seconds) {
        if (!key) return;
        const safe = Math.max(0, Math.floor(Number(seconds) || 0));
        progress.value = { ...progress.value, [key]: safe };
      }

      function progressFor(item) {
        if (!item) return 0;
        return Number(progress.value[videoKey(item)]) || 0;
      }

      // ── 播放 ───────────────────────────────────────────────────────────────
      function playerSrc() {
        const item = current.value;
        if (!item) return '';
        const id = item.bvid ? `bvid=${encodeURIComponent(item.bvid)}` : `aid=${Number(item.aid) || 0}`;
        const params = [
          id,
          `autoplay=${state.silent ? 0 : 1}`,
          'high_quality=1',
          'danmaku=1',
        ];
        if (state.startOffset > 0) params.push(`t=${Math.floor(state.startOffset)}`);
        if (state.muted) params.push('mute=1');
        return `https://player.bilibili.com/player.html?${params.join('&')}`;
      }

      function clearPlaybackTimers() {
        if (endTimer) {
          clearTimeout(endTimer);
          endTimer = null;
        }
        if (progressTimer) {
          clearInterval(progressTimer);
          progressTimer = null;
        }
      }

      function startProgressTimer() {
        if (progressTimer) clearInterval(progressTimer);
        let ticks = 0;
        progressTimer = setInterval(() => {
          if (!state.cur || state.silent) return;
          elapsed.value = Math.max(0, startOffset + (Date.now() - playStartedAt) / 1000);
          ticks += 1;
          if (ticks % 5 === 0 && state.cur) {
            const duration = parseDuration(state.cur.duration);
            if (!duration || elapsed.value < duration - 1) {
              setProgress(videoKey(state.cur), elapsed.value);
              saveProgress();
            }
          }
        }, 1000);
      }

      function armEndTimer(seconds) {
        if (endTimer) clearTimeout(endTimer);
        endTimer = null;
        const remaining = Number(seconds) || 0;
        if (remaining <= 0) return;
        endTimer = setTimeout(handleEnded, remaining * 1000 + 1200);
      }

      function captureProgress() {
        if (!state.cur || state.silent) return;
        const duration = parseDuration(state.cur.duration);
        const seconds = startOffset + (Date.now() - playStartedAt) / 1000;
        if (!duration || seconds < duration - 1) {
          setProgress(videoKey(state.cur), seconds);
          saveProgress();
        }
      }

      function handleEnded() {
        const item = state.cur;
        if (!item) return;
        const key = videoKey(item);
        if (progress.value[key] !== undefined) {
          const next = { ...progress.value };
          delete next[key];
          progress.value = next;
          saveProgress();
        }
        if (state.endMode === 'repeat') {
          play(item, { start: 0, muted: true, silent: false, force: true });
          return;
        }
        if (!state.autoplay) {
          clearPlaybackTimers();
          return;
        }
        nextPlay(true);
      }

      function play(item, options = {}) {
        if (!item) return;
        const key = videoKey(item);
        if (!key) return;
        if (state.cur && videoKey(state.cur) !== key) captureProgress();
        const duration = parseDuration(item.duration);
        let start = options.start;
        if (start === undefined) start = progressFor(item);
        if (duration > 0 && start >= duration - 2) start = 0;
        startOffset = Math.max(0, Math.floor(Number(start) || 0));
        state.startOffset = startOffset;
        state.cur = item;
        state.open = true;
        state.minimized = false;
        state.histView = false;
        state.helpView = false;
        state.fullscreen = false;
        state.silent = options.silent === true;
        state.muted = options.muted === true;
        state.kw = '';
        playStartedAt = Date.now();
        elapsed.value = startOffset;
        seq.value += 1;
        clearPlaybackTimers();
        startProgressTimer();
        armEndTimer(duration > 0 ? Math.max(0, duration - startOffset) : 0);
        void addHistory(item);
        saveStateSoon();
        nextTick(() => {
          if (inputEl.value) inputEl.value.value = '';
        });
      }

      function togglePlayPause() {
        if (!current.value) return;
        if (state.silent) {
          play(current.value, { start: progressFor(current.value) });
        } else {
          captureProgress();
          state.silent = true;
          seq.value += 1;
          clearPlaybackTimers();
          saveStateSoon();
        }
      }

      function nextPlay(auto = false) {
        if (!state.items.length) return;
        const index = state.items.findIndex((item) => videoKey(item) === currentKey.value);
        const next = index >= 0 && index + 1 < state.items.length ? state.items[index + 1] : state.items[0];
        if (next) play(next, { muted: auto, silent: false });
      }

      function prevPlay() {
        if (!state.items.length) return;
        const index = state.items.findIndex((item) => videoKey(item) === currentKey.value);
        const prev = index > 0 ? state.items[index - 1] : state.items[state.items.length - 1];
        if (prev) play(prev, { silent: false });
      }

      function randomPlay() {
        if (!state.items.length) {
          void loadList(state.tab, state.topic, state.region, 1, false);
          return;
        }
        const item = state.items[Math.floor(Math.random() * state.items.length)];
        play(item, { silent: false });
      }

      function onIframeLoad() {
        if (!state.cur || state.silent) return;
        playStartedAt = Date.now();
        const duration = parseDuration(state.cur.duration);
        armEndTimer(duration > 0 ? Math.max(0, duration - startOffset) : 0);
        startProgressTimer();
      }

      // ── 列表 ───────────────────────────────────────────────────────────────
      function feedArgs(tab, topic, region, page) {
        if (tab === 'rec') {
          return topic
            ? { kind: 'search', keyword: topic, pn: page }
            : { kind: 'hot', pn: page };
        }
        if (tab === 'hot' || tab === 'pick') return { kind: 'hot', pn: page };
        if (tab === 'rank') return { kind: 'rank', rid: region || 0, pn: page };
        if (tab === 'search') return { kind: 'search', keyword: topic || '', pn: page };
        if (tab === 'ai') return { kind: 'search', keyword: topic || 'AI', pn: page };
        if (tab === 'follow') {
          const follow = follows.value.find((item) => String(item.mid) === String(topic));
          return {
            kind: 'upper',
            mid: topic || '',
            name: (follow && follow.name) || '',
            pn: page,
          };
        }
        return { kind: 'hot', pn: page };
      }

      async function loadList(tab, topic, region, page, append) {
        if (tab === 'follow' && state.followTab === 'follows') return;
        const myGen = ++gen;
        loading.value = true;
        error.value = '';
        const args = feedArgs(tab, topic, region, page);
        try {
          const result = await call('feed', args);
          if (myGen !== gen) return;
          const items = Array.isArray(result?.list) ? result.list : [];
          if (!append) {
            state.items = items;
            state.page = page;
            state.done = Boolean(result?.done) || items.length === 0;
          } else {
            const merged = state.items.concat(items);
            const seen = new Set();
            state.items = merged.filter((item) => {
              const key = videoKey(item);
              if (!key || seen.has(key)) return false;
              seen.add(key);
              return true;
            });
            state.page = page;
            state.done = Boolean(result?.done) || items.length === 0;
          }
          state.tab = tab;
          state.topic = topic || '';
          state.region = region || 0;
          if (!items.length) error.value = '这个频道暂时没有内容';
        } catch (err) {
          if (myGen !== gen) return;
          error.value = err?.message || '加载失败';
        } finally {
          if (myGen === gen) loading.value = false;
        }
      }

      function loadMore() {
        if (state.done || loading.value) return;
        void loadList(state.tab, state.topic, state.region, state.page + 1, true);
      }

      function pushNav() {
        navStack.push({
          tab: state.tab,
          topic: state.topic,
          region: state.region,
          kw: state.kw,
          followTab: state.followTab,
        });
        if (navStack.length > 20) navStack.shift();
      }

      function goBack() {
        const prev = navStack.pop();
        if (!prev) return;
        state.histView = false;
        state.helpView = false;
        state.followTab = prev.followTab;
        state.kw = prev.kw;
        if (prev.tab === 'follow' && prev.followTab === 'follows') {
          state.tab = 'follow';
          state.topic = '';
          void loadFollows();
          return;
        }
        void loadList(prev.tab, prev.topic, prev.region, 1, false);
      }

      function openTab(tab) {
        pushNav();
        state.histView = false;
        state.helpView = false;
        if (tab === 'follow') {
          state.tab = 'follow';
          state.followTab = 'follows';
          state.topic = '';
          void loadFollows();
          return;
        }
        state.followTab = 'follows';
        state.topic = '';
        state.items = [];
        state.done = false;
        void loadList(tab, '', state.region, 1, false);
      }

      function openTopic(topic) {
        pushNav();
        state.histView = false;
        state.helpView = false;
        void loadList(state.tab, topic, state.region, 1, false);
      }

      function openFollow(follow) {
        pushNav();
        state.tab = 'follow';
        state.followTab = 'videos';
        state.topic = String(follow.mid);
        void loadList('follow', String(follow.mid), 0, 1, false);
      }

      async function doSearch() {
        const text = String(state.kw || '').trim();
        if (!text) return;
        if (/BV[0-9A-Za-z]{10}/.test(text) || /av\d+/i.test(text)) {
          try {
            const item = await call('resolve', { input: text });
            if (item) {
              play(item, { silent: false });
              addSearchHist(text);
              return;
            }
          } catch (err) {
            showToast(err?.message || '无法解析视频地址');
            return;
          }
        }
        pushNav();
        state.histView = false;
        state.helpView = false;
        state.tab = 'search';
        state.topic = text;
        await loadList('search', text, 0, 1, false);
        addSearchHist(text);
      }

      function addSearchHist(text) {
        const list = [text, ...searchHist.value.filter((item) => item !== text)].slice(0, 20);
        searchHist.value = list;
        saveLS(SEARCH_KEY, list);
      }

      // ── 关注 / 历史 ────────────────────────────────────────────────────────
      async function loadFollows() {
        try {
          const result = await call('follows_list');
          follows.value = Array.isArray(result?.follows) ? result.follows : [];
        } catch {
          follows.value = [];
        }
      }

      async function loadHistory() {
        try {
          const result = await call('history_list');
          history.value = Array.isArray(result?.history) ? result.history : [];
        } catch {
          history.value = [];
        }
      }

      function isFollowed(mid) {
        return follows.value.some((item) => Number(item.mid) === Number(mid));
      }

      async function toggleFollow(item) {
        const mid = Number(item?.mid);
        if (!mid) {
          showToast('无法识别 UP 主');
          return;
        }
        if (isFollowed(mid)) {
          try {
            await call('follow_remove', { mid });
            follows.value = follows.value.filter((follow) => Number(follow.mid) !== mid);
          } catch (err) {
            showToast(err?.message || '取消关注失败');
          }
          return;
        }
        try {
          const follow = {
            mid,
            name: item.author || 'UP 主',
            face: item.face || item.pic || '',
            latest_bvid: item.bvid || '',
          };
          await call('follow_add', follow);
          follows.value = follows.value.concat([follow]);
        } catch (err) {
          showToast(err?.message || '关注失败');
        }
      }

      async function addHistory(item) {
        if (!item) return;
        const entry = {
          bvid: item.bvid || '',
          aid: item.aid || 0,
          title: item.title || '',
          pic: item.pic || '',
          author: item.author || '',
          duration: item.duration || 0,
        };
        const key = videoKey(entry);
        history.value = [entry, ...history.value.filter((old) => videoKey(old) !== key)].slice(0, 200);
        try {
          await call('history_add', entry);
        } catch {
          /* 历史写入失败不影响播放 */
        }
      }

      async function clearHistory() {
        try {
          await call('history_clear');
        } catch {
          /* ignore */
        }
        history.value = [];
      }

      // ── 窗口交互 ───────────────────────────────────────────────────────────
      function beginDrag(event, mode) {
        if (event.button !== undefined && event.button !== 0) return;
        if (dragState) return;
        const target = event.target;
        if (target && typeof target.closest === 'function' && target.closest('button, input, select, textarea, a, iframe')) {
          return;
        }
        try {
          event.currentTarget?.setPointerCapture?.(event.pointerId);
        } catch {
          /* 指针捕获失败不阻断拖拽 */
        }
        const element = windowEl.value;
        const rect = element ? element.getBoundingClientRect() : null;
        dragState = {
          startX: event.clientX,
          startY: event.clientY,
          baseX: state.x,
          baseY: state.y,
          w: rect ? rect.width : state.w,
          h: rect ? rect.height : state.h,
        };
        window.addEventListener('pointermove', onDragMove);
        window.addEventListener('pointerup', onDragEnd, { once: true });
        window.addEventListener('pointercancel', onDragEnd, { once: true });
        event.preventDefault();
      }

      function onDragMove(event) {
        if (!dragState) return;
        state.x = Math.max(
          8,
          Math.min(dragState.baseX + event.clientX - dragState.startX, window.innerWidth - dragState.w - 8),
        );
        state.y = Math.max(
          topY(),
          Math.min(dragState.baseY + event.clientY - dragState.startY, window.innerHeight - dragState.h - 8),
        );
      }

      function onDragEnd() {
        dragState = null;
        window.removeEventListener('pointermove', onDragMove);
        window.removeEventListener('pointerup', onDragEnd);
        window.removeEventListener('pointercancel', onDragEnd);
        saveStateSoon();
      }

      function beginResize(event) {
        if (event.button !== undefined && event.button !== 0) return;
        if (resizeState) return;
        try {
          event.currentTarget?.setPointerCapture?.(event.pointerId);
        } catch {
          /* ignore */
        }
        const rect = windowEl.value?.getBoundingClientRect();
        const mini = state.uiMode === 'mini';
        resizeState = {
          mini,
          startX: event.clientX,
          startY: event.clientY,
          w: rect ? rect.width : mini ? state.mw : state.w,
          h: rect ? rect.height : mini ? state.mh : state.h,
        };
        window.addEventListener('pointermove', onResizeMove);
        window.addEventListener('pointerup', onResizeEnd, { once: true });
        window.addEventListener('pointercancel', onResizeEnd, { once: true });
        event.preventDefault();
        event.stopPropagation();
      }

      function onResizeMove(event) {
        if (!resizeState) return;
        const width = Math.min(
          resizeState.w + event.clientX - resizeState.startX,
          window.innerWidth - state.x - 8,
        );
        const height = Math.min(
          resizeState.h + event.clientY - resizeState.startY,
          window.innerHeight - state.y - 8,
        );
        if (resizeState.mini) {
          state.mw = Math.max(240, width);
          state.mh = Math.max(135, height);
        } else {
          state.w = Math.max(MIN_W, width);
          state.h = Math.max(MIN_H, height);
        }
      }

      function onResizeEnd() {
        resizeState = null;
        window.removeEventListener('pointermove', onResizeMove);
        window.removeEventListener('pointerup', onResizeEnd);
        window.removeEventListener('pointercancel', onResizeEnd);
        saveStateSoon();
      }

      function beginBallDrag(event) {
        if (event.button !== undefined && event.button !== 0) return;
        if (ballDrag) return;
        try {
          event.currentTarget?.setPointerCapture?.(event.pointerId);
        } catch {
          /* ignore */
        }
        ballDrag = {
          startX: event.clientX,
          startY: event.clientY,
          baseX: state.bx,
          baseY: state.by,
        };
        movedBall = false;
        window.addEventListener('pointermove', onBallMove);
        window.addEventListener('pointerup', onBallUp, { once: true });
        window.addEventListener('pointercancel', onBallCancel, { once: true });
        event.preventDefault();
      }

      function onBallMove(event) {
        if (!ballDrag) return;
        const dx = event.clientX - ballDrag.startX;
        const dy = event.clientY - ballDrag.startY;
        if (Math.abs(dx) + Math.abs(dy) > 4) movedBall = true;
        state.bx = Math.max(8, Math.min(ballDrag.baseX + dx, window.innerWidth - 48));
        state.by = Math.max(topY(), Math.min(ballDrag.baseY + dy, window.innerHeight - 48));
      }

      function onBallUp() {
        ballDrag = null;
        window.removeEventListener('pointermove', onBallMove);
        window.removeEventListener('pointerup', onBallUp);
        window.removeEventListener('pointercancel', onBallCancel);
        saveStateSoon();
        if (!movedBall) {
          state.open = true;
          state.minimized = false;
          clampWindow();
        }
      }

      function onBallCancel() {
        ballDrag = null;
        window.removeEventListener('pointermove', onBallMove);
        window.removeEventListener('pointerup', onBallUp);
        window.removeEventListener('pointercancel', onBallCancel);
        saveStateSoon();
      }

      function minimizeWindow() {
        if (!state.cur) {
          state.open = false;
          saveStateNow();
          return;
        }
        state.minimized = true;
        state.open = true;
        saveStateNow();
      }

      function closeWindow() {
        captureProgress();
        state.open = false;
        state.minimized = false;
        state.fullscreen = false;
        state.silent = true;
        clearPlaybackTimers();
        saveStateNow();
      }

      function toggleFullscreen() {
        state.fullscreen = !state.fullscreen;
        if (state.fullscreen) clampWindow();
      }

      function setMode(mode) {
        state.uiMode = mode;
        state.fullscreen = false;
        nextTick(clampWindow);
        saveStateSoon();
      }

      // ── 快捷键 ─────────────────────────────────────────────────────────────
      function onKeydown(event) {
        if (!state.open) return;
        const target = event.target;
        const tag = target && target.tagName ? String(target.tagName).toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select') {
          if (event.key === 'Escape') target.blur();
          return;
        }
        if (event.key === 'Escape') {
          if (state.fullscreen) {
            state.fullscreen = false;
          } else if (state.histView || state.helpView) {
            state.histView = false;
            state.helpView = false;
          } else if (navStack.length) {
            goBack();
          } else {
            closeWindow();
          }
          event.preventDefault();
          return;
        }
        if (event.key === 'm' || event.key === 'M') {
          setMode(state.uiMode === 'mini' ? 'normal' : 'mini');
          event.preventDefault();
          return;
        }
        if (event.key === 'n' || event.key === 'N') {
          setMode(state.uiMode === 'video' ? 'normal' : 'video');
          event.preventDefault();
          return;
        }
        if (event.key === 'ArrowLeft') {
          prevPlay();
          event.preventDefault();
        } else if (event.key === 'ArrowRight') {
          nextPlay(false);
          event.preventDefault();
        }
      }

      function onResize() {
        clampWindow();
        clampBall();
      }

      // ── 渲染 ───────────────────────────────────────────────────────────────
      function renderBall() {
        return h(
          'button',
          {
            class: ['gdbili-ball', { pulse: state.minimized }],
            style: { left: `${state.bx}px`, top: `${state.by}px` },
            title: state.minimized ? '恢复哔哩哔哩浮窗' : '打开哔哩哔哩',
            onPointerdown: beginBallDrag,
            onClick: () => {
              // 拖拽后的 click 只用来消费 movedBall，不打开窗口；
              // 普通点击 / 无障碍 AXPress 都能打开。
              if (movedBall) {
                movedBall = false;
                return;
              }
              state.open = true;
              state.minimized = false;
              clampWindow();
            },
          },
          icon('play', 18),
        );
      }

      function renderHeader() {
        return h('div', { class: 'gdbili-header', onPointerdown: (event) => beginDrag(event) }, [
          h('span', { class: 'gdbili-brand' }, '哔哩哔哩'),
          navStack.length
            ? h(
                'button',
                {
                  class: 'gdbili-hbtn',
                  type: 'button',
                  title: '返回',
                  onPointerdown: (event) => event.stopPropagation(),
                  onClick: goBack,
                },
                icon('back', 13),
              )
            : null,
          h('div', { class: 'gdbili-search' }, [
            h('input', {
              class: 'gdbili-input',
              ref: inputEl,
              value: state.kw,
              placeholder: '搜索或粘贴 BV/av 链接',
              onInput: (event) => {
                state.kw = event.target.value;
              },
              onKeydown: (event) => {
                if (event.key === 'Enter') void doSearch();
              },
            }),
            h(
              'button',
              {
                class: 'gdbili-hbtn',
                type: 'button',
                title: '搜索',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: () => void doSearch(),
              },
              icon('search', 13),
            ),
            h(
              'button',
              {
                class: 'gdbili-hbtn',
                type: 'button',
                title: '随机播放',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: randomPlay,
              },
              icon('star', 13),
            ),
            h(
              'button',
              {
                class: 'gdbili-hbtn',
                type: 'button',
                title: '观看历史',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: () => {
                  state.histView = true;
                  state.helpView = false;
                },
              },
              icon('history', 13),
            ),
            h(
              'button',
              {
                class: 'gdbili-hbtn',
                type: 'button',
                title: canWebview ? '登录哔哩哔哩账号（大会员清晰度）' : '登录需要桌面版',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: openLogin,
              },
              icon('user', 13),
            ),
            h(
              'button',
              {
                class: 'gdbili-hbtn',
                type: 'button',
                title: '帮助',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: () => {
                  state.helpView = true;
                  state.histView = false;
                },
              },
              icon('help', 13),
            ),
            h(
              'button',
              {
                class: 'gdbili-hbtn',
                type: 'button',
                title: '最小化到悬浮球',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: minimizeWindow,
              },
              icon('minimize', 13),
            ),
            h(
              'button',
              {
                class: ['gdbili-hbtn', 'close'],
                type: 'button',
                title: '关闭',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: closeWindow,
              },
              icon('close', 13),
            ),
          ]),
        ]);
      }

      function renderTabs() {
        const tabs = [
          ['rec', '推荐'],
          ['hot', '热门'],
          ['rank', '排行'],
          ['pick', '精选'],
          ['follow', '关注'],
          ['ai', 'AI'],
        ];
        return h(
          'div',
          { class: 'gdbili-tabs' },
          tabs.map(([key, label]) =>
            h(
              'button',
              {
                key,
                class: ['gdbili-tab', { on: state.tab === key && !state.topic }],
                type: 'button',
                onClick: () => openTab(key),
              },
              label,
            ),
          ),
        );
      }

      function renderChips() {
        if (!chips.value.length) {
          if (state.tab === 'search' && !state.topic && searchHist.value.length) {
            return h(
              'div',
              { class: 'gdbili-chips' },
              searchHist.value.slice(0, 10).map((keyword) =>
                h(
                  'button',
                  {
                    key: keyword,
                    class: 'gdbili-chip',
                    type: 'button',
                    onClick: () => {
                      state.kw = keyword;
                      void doSearch();
                    },
                  },
                  keyword,
                ),
              ),
            );
          }
          return null;
        }
        return h(
          'div',
          { class: 'gdbili-chips' },
          chips.value.map((topic) =>
            h(
              'button',
              {
                key: topic,
                class: ['gdbili-chip', { on: state.topic === topic }],
                type: 'button',
                onClick: () => openTopic(topic),
              },
              topic,
            ),
          ),
        );
      }

      function renderOptions() {
        return h('div', { class: 'gdbili-opts' }, [
          h(
            'div',
            {
              class: 'gdbili-opt',
              onClick: () => {
                state.autoplay = !state.autoplay;
                saveStateSoon();
              },
            },
            [
              h('span', { class: ['gdbili-toggle', { on: state.autoplay }] }),
              h('span', null, state.autoplay ? '自动播:开' : '自动播:关'),
            ],
          ),
          h(
            'div',
            {
              class: 'gdbili-opt',
              onClick: () => {
                state.endMode = state.endMode === 'next' ? 'repeat' : 'next';
                saveStateSoon();
              },
            },
            [
              h('span', { class: ['gdbili-toggle', { on: state.endMode === 'repeat' }] }),
              h('span', null, state.endMode === 'next' ? '播完:下一个' : '播完:重播'),
            ],
          ),
          h('span', { style: { marginLeft: 'auto' } }, `已看 ${historyKeys.value.size}`),
        ]);
      }

      function renderPlayer() {
        if (!current.value) {
          return h(
            'div',
            {
              class: ['gdbili-player', state.uiMode === 'normal' ? '' : 'fill'],
              style: state.uiMode === 'normal' ? { height: `${Math.round(state.w * 9 / 16)}px` } : {},
            },
            [h('div', { class: 'gdbili-player-hint' }, '选择一个视频开始播放')],
          );
        }
        const style =
          state.uiMode === 'normal'
            ? { height: `${Math.round(state.w * 9 / 16)}px` }
            : {};
        return h(
          'div',
          {
            ref: playerEl,
            class: [
              'gdbili-player',
              { fill: state.uiMode !== 'normal', fullscreen: state.fullscreen },
            ],
            style,
          },
          [
            canWebview
              ? h('webview', {
                  key: `wv-${seq.value}`,
                  src: playerSrc(),
                  class: 'gdbili-webview',
                  useragent: BILI_UA,
                })
              : h('iframe', {
                  key: `if-${seq.value}`,
                  src: playerSrc(),
                  title: current.value.title,
                  allowfullscreen: true,
                  frameborder: '0',
                  scrolling: 'no',
                  // 不允许 iframe 顶层导航/弹窗，避免点播放器跳到站点页面；
                  // 播放器自身的脚本、存储、全屏仍然可用。
                  sandbox: 'allow-scripts allow-same-origin allow-presentation allow-forms',
                  onLoad: onIframeLoad,
                }),
            state.fullscreen
              ? h(
                  'button',
                  {
                    class: 'gdbili-hbtn',
                    type: 'button',
                    style: { position: 'absolute', top: '10px', right: '10px', zIndex: 5 },
                    onClick: toggleFullscreen,
                  },
                  '退出全屏',
                )
              : null,
            state.uiMode !== 'normal'
              ? h(
                  'div',
                  { class: 'gdbili-mini-ctrl' },
                  [
                    h('button', { type: 'button', onClick: prevPlay }, '上一个'),
                    h('button', { type: 'button', onClick: () => nextPlay(false) }, '下一个'),
                    h('button', { type: 'button', onClick: togglePlayPause }, state.silent ? '继续' : '暂停'),
                    h('button', { type: 'button', onClick: toggleFullscreen }, state.fullscreen ? '退出全屏' : '全屏'),
                    h('button', { type: 'button', onClick: () => setMode('normal') }, '还原'),
                    h('button', { type: 'button', onClick: minimizeWindow }, '—'),
                    h('button', { type: 'button', onClick: closeWindow }, '×'),
                  ],
                )
              : null,
          ],
        );
      }

      function renderNextRow() {
        const next = nextItem.value;
        return h('div', { class: 'gdbili-nextrow' }, [
          h(
            'span',
            { class: 'gdbili-nextinfo' },
            next
              ? [h('b', null, '下一条：'), next.title]
              : '暂无下一条',
          ),
          h('div', { class: 'gdbili-meta' }, [
            h('button', { class: 'gdbili-mbtn', type: 'button', onClick: () => setMode('mini') }, '迷你'),
            h('button', { class: 'gdbili-mbtn', type: 'button', onClick: () => setMode('video') }, '专注'),
            h('button', { class: 'gdbili-mbtn', type: 'button', onClick: toggleFullscreen }, '全屏'),
            h('button', { class: 'gdbili-mbtn', type: 'button', onClick: prevPlay }, '上一个'),
            h('button', { class: 'gdbili-mbtn', type: 'button', onClick: () => nextPlay(false) }, '下一个'),
          ]),
        ]);
      }

      function renderFollowRow(item) {
        const followed = isFollowed(item.mid);
        return h(
          'div',
          { class: 'gdbili-panel-item', onClick: () => openFollow(item) },
          [
            item.face
              ? h('img', {
                  class: 'gdbili-face',
                  src: imageUrl(item.face),
                  alt: '',
                  onError: (event) => {
                    event.currentTarget.style.visibility = 'hidden';
                  },
                })
              : h('div', { class: 'gdbili-face' }),
            h('div', { class: 'gdbili-panel-info' }, [
              h('div', { class: 'gdbili-panel-name' }, item.name || `UP ${item.mid}`),
              h('div', { class: 'gdbili-panel-sub' }, item.latest_bvid ? '点击查看最新视频' : '点击查看视频'),
            ]),
            h(
              'button',
              {
                class: ['gdbili-follow', { on: followed }],
                type: 'button',
                onClick: (event) => {
                  event.stopPropagation();
                  void toggleFollow(item);
                },
              },
              followed ? '已关注' : '关注',
            ),
          ],
        );
      }

      function renderRows() {
        if (isFollowTab.value && state.followTab === 'follows') {
          if (!follows.value.length) {
            return h('div', { class: 'gdbili-empty' }, '还没有关注的 UP 主\n在视频右侧点“+ 关注”即可加入');
          }
          return h('div', { class: 'gdbili-list' }, follows.value.map((item) => renderFollowRow(item)));
        }
        if (loading.value && state.items.length === 0) {
          return h('div', { class: 'gdbili-loading' }, '加载中…');
        }
        if (error.value && state.items.length === 0) {
          return h('div', { class: 'gdbili-empty' }, [
            h('div', null, error.value),
            h(
              'button',
              {
                class: 'gdbili-btn',
                type: 'button',
                style: { marginTop: '8px' },
                onClick: () => void loadList(state.tab, state.topic, state.region, 1, false),
              },
              '重试',
            ),
          ]);
        }
        if (!state.items.length) {
          return h('div', { class: 'gdbili-empty' }, '这个频道暂时没有内容');
        }
        return h('div', { class: 'gdbili-list' }, [
          state.tab === 'rank'
            ? h(
                'div',
                { class: 'gdbili-opts', style: { padding: '6px 10px' } },
                [
                  h('span', null, '分区：'),
                  h(
                    'select',
                    {
                      class: 'gdbili-select',
                      value: state.region,
                      onChange: (event) => {
                        const region = Number(event.target.value) || 0;
                        state.region = region;
                        void loadList('rank', '', region, 1, false);
                      },
                      style: {
                        border: '1px solid var(--gd-color-border)',
                        borderRadius: '6px',
                        background: 'transparent',
                        color: 'inherit',
                        fontSize: '10px',
                        padding: '2px 4px',
                      },
                    },
                    RANK_REGIONS.map((region) =>
                      h('option', { value: region.id }, region.name),
                    ),
                  ),
                ],
              )
            : null,
          ...state.items.map((item) => {
            const active = videoKey(item) === currentKey.value;
            const watched = historyKeys.value.has(videoKey(item));
            const resume = progressFor(item);
            return h(
              'div',
              {
                key: videoKey(item),
                class: ['gdbili-row', { cur: active }],
                onClick: () => play(item, { silent: false }),
              },
              [
                item.pic
                  ? h('img', {
                      class: 'gdbili-cover',
                      src: imageUrl(item.pic),
                      alt: '',
                      loading: 'lazy',
                      onError: (event) => {
                        event.currentTarget.style.visibility = 'hidden';
                      },
                    })
                  : h('div', { class: 'gdbili-cover gdbili-cover-ph' }, icon('play', 18)),
                h('div', { class: 'gdbili-info' }, [
                  h('div', { class: 'gdbili-title' }, [
                    item.title,
                    watched ? h('span', { class: 'gdbili-badge' }, '已看') : null,
                  ]),
                  h(
                    'div',
                    { class: 'gdbili-sub' },
                    [
                      item.author || '未知 UP',
                      item.play ? `${formatCount(item.play)} 播放` : '',
                      resume > 3 ? `续 ${formatTime(resume)}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  ),
                ]),
                h('div', { class: 'gdbili-side' }, [
                  h('span', null, formatTime(item.duration)),
                  item.mid
                    ? h(
                        'button',
                        {
                          class: ['gdbili-follow', { on: isFollowed(item.mid) }],
                          type: 'button',
                          onClick: (event) => {
                            event.stopPropagation();
                            void toggleFollow(item);
                          },
                        },
                        isFollowed(item.mid) ? '已关注' : '+ 关注',
                      )
                    : null,
                ]),
              ],
            );
          }),
          h(
            'button',
            {
              class: 'gdbili-more',
              type: 'button',
              disabled: state.done || loading.value,
              onClick: loadMore,
            },
            state.done ? '没有更多了' : loading.value ? '加载中…' : '加载更多',
          ),
        ]);
      }

      function renderHistoryPanel() {
        return h('div', { class: 'gdbili-panel' }, [
          h('div', { class: 'gdbili-panel-title' }, [
            h('span', null, `观看历史 · ${history.value.length}`),
            h(
              'button',
              { class: 'gdbili-btn', type: 'button', onClick: clearHistory },
              '清空',
            ),
          ]),
          history.value.length
            ? history.value.map((item) =>
                h(
                  'div',
                  {
                    key: videoKey(item),
                    class: 'gdbili-panel-item',
                    onClick: () =>
                      play(
                        {
                          bvid: item.bvid,
                          aid: item.aid,
                          title: item.title,
                          pic: item.pic,
                          author: item.author,
                          duration: item.duration || 0,
                          mid: 0,
                          face: '',
                          play: 0,
                          danmaku: 0,
                        },
                        { start: progressFor(item), silent: false },
                      ),
                  },
                  [
                    item.pic
                      ? h('img', {
                          class: 'gdbili-cover',
                          src: imageUrl(item.pic),
                          alt: '',
                          onError: (event) => {
                            event.currentTarget.style.visibility = 'hidden';
                          },
                        })
                      : h('div', { class: 'gdbili-cover gdbili-cover-ph' }, icon('play', 16)),
                    h('div', { class: 'gdbili-panel-info' }, [
                      h('div', { class: 'gdbili-panel-name' }, item.title),
                      h(
                        'div',
                        { class: 'gdbili-panel-sub' },
                        `${item.author || '未知 UP'}${progressFor(item) > 3 ? ` · 续 ${formatTime(progressFor(item))}` : ''}`,
                      ),
                    ]),
                    h('span', { class: 'gdbili-panel-sub' }, formatAgo(item.at)),
                  ],
                ),
              )
            : h('div', { class: 'gdbili-empty' }, '还没有观看记录'),
        ]);
      }

      function renderHelpPanel() {
        return h('div', { class: 'gdbili-help' }, [
          h('h4', null, '快捷键'),
          h('div', null, [h('span', { class: 'k' }, '←'), '上一个视频']),
          h('div', null, [h('span', { class: 'k' }, '→'), '下一个视频']),
          h('div', null, [h('span', { class: 'k' }, 'M'), '切换迷你模式']),
          h('div', null, [h('span', { class: 'k' }, 'N'), '切换专注模式']),
          h('div', null, [h('span', { class: 'k' }, 'Esc'), '返回上一页 / 关闭']),
          h('h4', { style: { marginTop: '12px' } }, '说明'),
          h(
            'div',
            { class: 'muted' },
            '哔哩哔哩浮窗插件（非官方）。视频通过官方播放器嵌入，关注与历史保存在本机插件数据目录；播放进度保存在本机浏览器。请遵守哔哩哔哩服务条款，仅用于个人学习。',
          ),
        ]);
      }

      function renderLoginPanel() {
        return h('div', { class: 'gdbili-login' }, [
          h('div', { class: 'gdbili-login-head' }, [
            h('span', null, '登录哔哩哔哩'),
            h('div', { class: 'gdbili-meta' }, [
              h('button', { class: 'gdbili-btn', type: 'button', onClick: finishLogin }, '完成登录'),
              h('button', { class: 'gdbili-btn', type: 'button', onClick: closeLogin }, '关闭'),
            ]),
          ]),
          canWebview
            ? h('webview', {
                ref: loginWebviewEl,
                src: 'https://passport.bilibili.com/login',
                class: 'gdbili-login-webview',
                useragent: BILI_UA,
              })
            : h(
                'div',
                { class: 'gdbili-empty' },
                '当前为网页版，无法共享站点登录态。请使用 GuaDa 桌面版登录。',
              ),
          h(
            'div',
            { class: 'gdbili-login-hint' },
            '扫码登录后，播放器会使用当前账号；大会员清晰度请在播放器内选择。登录 Cookie 由 Electron 会话保存，插件不读取。',
          ),
        ]);
      }

      function renderNormal() {
        return [
          renderHeader(),
          renderTabs(),
          renderChips(),
          renderOptions(),
          renderPlayer(),
          renderNextRow(),
          renderRows(),
        ];
      }

      function renderWindow() {
        const minimized = state.minimized;
        if (!state.open && !minimized) return null;
        if (state.loginOpen) {
          return h(
            'div',
            {
              ref: windowEl,
              class: 'gdbili-window',
              style: {
                left: `${state.x}px`,
                top: `${state.y}px`,
                width: `${state.w}px`,
                height: `${state.h}px`,
              },
            },
            [renderHeader(), renderLoginPanel()],
          );
        }
        if (state.histView) {
          return h(
            'div',
            {
              ref: windowEl,
              class: 'gdbili-window',
              style: {
                left: `${state.x}px`,
                top: `${state.y}px`,
                width: `${state.w}px`,
                height: `${state.h}px`,
              },
            },
            [renderHeader(), renderHistoryPanel()],
          );
        }
        if (state.helpView) {
          return h(
            'div',
            {
              ref: windowEl,
              class: 'gdbili-window',
              style: {
                left: `${state.x}px`,
                top: `${state.y}px`,
                width: `${state.w}px`,
                height: `${state.h}px`,
              },
            },
            [renderHeader(), renderHelpPanel()],
          );
        }
        if (state.uiMode === 'mini') {
          return h(
            'div',
            {
              ref: windowEl,
              class: ['gdbili-window', 'mini', { minimized }],
              style: {
                left: `${state.x}px`,
                top: `${state.y}px`,
                width: `${state.mw}px`,
                height: `${state.mh}px`,
              },
            },
            [
              renderPlayer(),
              h('div', {
                class: 'gdbili-mini-drag',
                title: '拖动',
                onPointerdown: (event) => beginDrag(event),
              }),
              h('div', { class: 'gdbili-resize', onPointerdown: beginResize }),
            ],
          );
        }
        if (state.uiMode === 'video') {
          return h(
            'div',
            {
              ref: windowEl,
              class: ['gdbili-window', { minimized }],
              style: {
                left: `${state.x}px`,
                top: `${state.y}px`,
                width: `${Math.max(VIDEO_MIN_W, state.w)}px`,
                height: `${Math.max(VIDEO_MIN_H, state.h)}px`,
              },
            },
            [
              h('div', { class: 'gdbili-dragbar', onPointerdown: (event) => beginDrag(event) }),
              renderPlayer(),
            ],
          );
        }
        return h(
          'div',
          {
            ref: windowEl,
            class: ['gdbili-window', { minimized }],
            style: {
              left: `${state.x}px`,
              top: `${state.y}px`,
              width: `${state.w}px`,
              height: `${state.h}px`,
            },
          },
          [
            ...renderNormal(),
            h('div', { class: 'gdbili-resize', onPointerdown: beginResize }),
          ],
        );
      }

      watch(
        () => state.cur,
        () => saveStateSoon(),
      );

      onMounted(async () => {
        styleEl = document.createElement('style');
        styleEl.dataset.gdbili = '1';
        styleEl.textContent = CSS;
        document.head.append(styleEl);
        window.addEventListener('resize', onResize);
        window.addEventListener('keydown', onKeydown);
        await Promise.all([loadFollows(), loadHistory()]);
        const tab = state.tab || 'rec';
        const topic = state.topic || '';
        if (tab === 'follow' && state.followTab === 'follows') {
          state.tab = 'follow';
        } else {
          await loadList(tab, topic, state.region || 0, 1, false);
        }
      });

      onUnmounted(() => {
        captureProgress();
        saveStateNow();
        saveProgress();
        clearPlaybackTimers();
        stopLoginPoll();
        if (toastTimer) clearTimeout(toastTimer);
        if (stateTimer) clearTimeout(stateTimer);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('keydown', onKeydown);
        window.removeEventListener('pointermove', onDragMove);
        window.removeEventListener('pointermove', onResizeMove);
        window.removeEventListener('pointermove', onBallMove);
        window.removeEventListener('pointerup', onDragEnd);
        window.removeEventListener('pointercancel', onDragEnd);
        window.removeEventListener('pointerup', onResizeEnd);
        window.removeEventListener('pointercancel', onResizeEnd);
        window.removeEventListener('pointerup', onBallUp);
        window.removeEventListener('pointercancel', onBallCancel);
        if (styleEl) styleEl.remove();
      });

      return () =>
        h('div', { class: 'gdbili-root' }, [
          (!state.open || state.minimized) ? renderBall() : null,
          renderWindow(),
          toast.value ? h('div', { class: 'gdbili-toast' }, toast.value) : null,
        ]);
    },
  };

  window.__GuaDaModuleLoader__.register(`${PLUGIN_ID}:BilibiliOverlay`, {
    default: BilibiliOverlay,
  });
})();
