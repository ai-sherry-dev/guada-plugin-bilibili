/**
 * 图片代理白名单：只允许哔哩哔哩自有图片域名，避免插件路由被当成开放代理。
 */
'use strict';

const ALLOWED_SUFFIXES = ['hdslb.com', 'biliimg.com'];
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function isAllowedHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  if (host === 'localhost' || host === '::1' || host.endsWith('.localhost')) return false;
  if (IPV4_RE.test(host) || host.includes(':')) return false;
  return ALLOWED_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

function normalizeImageUrl(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  if (text.startsWith('//')) return `https:${text}`;
  if (text.startsWith('http://')) return `https://${text.slice(7)}`;
  return text;
}

function assertAllowedUrl(raw, base) {
  let url;
  try {
    url = new URL(String(raw), base);
  } catch {
    throw new Error('无效的图片地址');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`不允许的协议: ${url.protocol}`);
  }
  if (!isAllowedHost(url.hostname)) {
    throw new Error(`不允许的域名: ${url.hostname}`);
  }
  return url;
}

module.exports = { ALLOWED_SUFFIXES, isAllowedHost, normalizeImageUrl, assertAllowedUrl };
