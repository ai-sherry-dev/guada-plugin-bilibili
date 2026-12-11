'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  mergeCookies,
  normalizeVideo,
  parseCount,
  parseDuration,
  stripTags,
} = require('../lib/bili');

test('parseDuration accepts seconds and clock strings', () => {
  assert.equal(parseDuration(90), 90);
  assert.equal(parseDuration('90'), 90);
  assert.equal(parseDuration('01:30'), 90);
  assert.equal(parseDuration('1:02:03'), 3723);
  assert.equal(parseDuration(''), 0);
  assert.equal(parseDuration('bad'), 0);
});

test('stripTags removes search highlight markup and entities', () => {
  assert.equal(stripTags('<em class="keyword">编程</em> &amp; 生活'), '编程 & 生活');
});

test('normalizeVideo handles popular shape', () => {
  const video = normalizeVideo({
    bvid: 'BV1xx411c7mD',
    aid: 123,
    title: '标题',
    pic: '//i0.hdslb.com/a.jpg',
    duration: 125,
    owner: { mid: 9, name: 'UP', face: '//i1.hdslb.com/f.jpg' },
    stat: { view: 1000, danmaku: 20 },
    pubdate: 1700000000,
  });
  assert.deepEqual(video, {
    bvid: 'BV1xx411c7mD',
    aid: 123,
    title: '标题',
    pic: 'https://i0.hdslb.com/a.jpg',
    duration: 125,
    author: 'UP',
    mid: 9,
    face: 'https://i1.hdslb.com/f.jpg',
    play: 1000,
    danmaku: 20,
    pubdate: 1700000000,
  });
});

test('normalizeVideo handles search shape', () => {
  const video = normalizeVideo({
    bvid: 'BV1yy411c7mE',
    title: '<em>搜索</em>结果',
    pic: 'http://i2.hdslb.com/b.jpg',
    duration: '03:05',
    author: '作者',
    mid: 77,
    upic: '//i0.hdslb.com/u.jpg',
    play: '1.2万',
    video_review: '34',
  });
  assert.equal(video.pic, 'https://i2.hdslb.com/b.jpg');
  assert.equal(video.duration, 185);
  assert.equal(video.title, '搜索结果');
  assert.equal(video.mid, 77);
  assert.equal(video.face, 'https://i0.hdslb.com/u.jpg');
  assert.equal(video.play, 12000);
});

test('parseCount handles Chinese units', () => {
  assert.equal(parseCount('1.2万'), 12000);
  assert.equal(parseCount('2.5亿'), 250000000);
  assert.equal(parseCount('123'), 123);
  assert.equal(parseCount('-'), 0);
  assert.equal(parseCount(99), 99);
});

test('normalizeVideo rejects entries without id', () => {
  assert.equal(normalizeVideo({ title: 'x' }), null);
});

test('mergeCookies keeps latest values and removes cleared ones', () => {
  assert.equal(
    mergeCookies('a=1; b=2', ['c=3; Path=/', 'b=; Max-Age=0', 'a=9']),
    'a=9; c=3',
  );
});
