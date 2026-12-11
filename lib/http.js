/**
 * 哔哩哔哩请求封装：UA / Referer / Origin、超时、Set-Cookie 捕获。
 */
'use strict';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const REFERER = 'https://www.bilibili.com/';
const ORIGIN = 'https://www.bilibili.com';
const DEFAULT_TIMEOUT_MS = 15_000;

function getSetCookies(res) {
  const headers = res.headers;
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  if (typeof headers.raw === 'function') return headers.raw()['set-cookie'] || [];
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

function baseHeaders(extra = {}) {
  return {
    'User-Agent': USER_AGENT,
    Referer: REFERER,
    Origin: ORIGIN,
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    ...extra,
  };
}

async function request(url, options = {}) {
  const controller = new AbortController();
  const timeoutMs = Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(new Error('请求超时')), timeoutMs);
  try {
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers: baseHeaders(options.headers),
      redirect: options.redirect || 'follow',
      signal: controller.signal,
    });
    const buffer = Buffer.from(await res.arrayBuffer());
    return {
      status: res.status,
      headers: res.headers,
      url: res.url,
      buffer,
      text: buffer.toString('utf-8'),
      setCookies: getSetCookies(res),
    };
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('请求超时');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(url, options = {}) {
  const res = await request(url, options);
  if (res.status >= 400) throw new Error(`接口 HTTP ${res.status}`);
  let json;
  try {
    json = JSON.parse(res.text);
  } catch {
    throw new Error('接口返回了非 JSON 内容（可能被风控）');
  }
  if (!json || typeof json !== 'object') throw new Error('接口返回为空');
  if (json.code !== undefined && Number(json.code) !== 0) {
    throw new Error(json.message || `接口错误码 ${json.code}`);
  }
  return json;
}

module.exports = { USER_AGENT, REFERER, ORIGIN, getSetCookies, request, getJson };
