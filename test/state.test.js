'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const {
  addHistory,
  loadState,
  normalizeState,
  removeFollow,
  saveState,
  upsertFollow,
} = require('../lib/state');

test('normalizes follows and history', () => {
  const state = normalizeState({
    follows: {
      '9': { mid: '9', name: 'UP', face: 'f', latest_bvid: 'BV1' },
      bad: { mid: 0 },
    },
    history: [
      { bvid: 'BV1', title: 'a' },
      { bvid: 'BV1', title: 'duplicate' },
      { aid: 2, title: 'b' },
    ],
  });
  assert.deepEqual(Object.keys(state.follows), ['9']);
  assert.equal(state.history.length, 2);
  assert.equal(state.history[0].title, 'a');
});

test('upsert/remove follow and add history dedupe', () => {
  const state = normalizeState({});
  upsertFollow(state, { mid: 7, name: 'UP' });
  assert.equal(state.follows['7'].name, 'UP');
  assert.equal(removeFollow(state, 7), true);
  assert.equal(removeFollow(state, 7), false);

  addHistory(state, { bvid: 'BV1', title: 'old' });
  addHistory(state, { bvid: 'BV1', title: 'new' });
  assert.equal(state.history.length, 1);
  assert.equal(state.history[0].title, 'new');
});

test('save/load roundtrip in data dir', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gd-bili-state-'));
  try {
    const state = normalizeState({});
    upsertFollow(state, { mid: 1, name: 'A', face: 'x' });
    addHistory(state, { bvid: 'BV1', title: 't', pic: 'p', author: 'a' });
    await saveState(dir, state);
    const loaded = await loadState(dir);
    assert.equal(loaded.follows['1'].name, 'A');
    assert.equal(loaded.history[0].title, 't');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('loadState falls back on invalid file', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gd-bili-state-'));
  try {
    await fs.writeFile(path.join(dir, 'state.json'), '{bad');
    const loaded = await loadState(dir);
    assert.deepEqual(loaded, { follows: {}, history: [] });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
