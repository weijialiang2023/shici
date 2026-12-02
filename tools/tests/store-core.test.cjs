const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../..');

function createMemoryStorage(initial = {}, options = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (options.failPrefix && String(key).startsWith(options.failPrefix)) {
        throw new Error('QuotaExceededError');
      }
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    keys() {
      return Array.from(map.keys());
    }
  };
}

function createStoreSandbox(options = {}) {
  const localStorage = createMemoryStorage(options.storage || {}, options.storageOptions);
  const sessionStorage = createMemoryStorage();
  const dispatchedEvents = [];
  let reloaded = false;
  let lastFetch = null;

  class FakeCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  class FakeBlob {
    constructor(parts, opts) {
      this.parts = parts;
      this.opts = opts;
    }
  }

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Map,
    Set,
    Array,
    Object,
    Number,
    String,
    Boolean,
    Uint32Array,
    AbortController,
    CustomEvent: FakeCustomEvent,
    Blob: FakeBlob,
    setTimeout: (fn) => {
      if (options.immediateTimers) fn();
      return 1;
    },
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    localStorage,
    sessionStorage,
    navigator: {},
    location: {
      protocol: options.protocol || 'http:',
      hostname: options.hostname || '127.0.0.1',
      reload() {
        reloaded = true;
      }
    },
    document: {
      dispatchEvent(evt) {
        dispatchedEvents.push(evt);
      },
      addEventListener() {}
    },
    addEventListener() {},
    fetch: async (url, init) => {
      lastFetch = { url, init };
      if (options.fetchHandler) return options.fetchHandler(url, init);
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, revision: 1 })
      };
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  for (const file of [
    'js/data.js',
    'js/domain/state-schema.js',
    'js/domain/srs-engine.js',
    'js/storage/state-integrity.js',
    'js/store.js'
  ]) {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    vm.runInNewContext(src, sandbox, { filename: file });
  }

  return {
    Store: sandbox.Store,
    StateIntegrity: sandbox.ShiciModules.StateIntegrity,
    localStorage,
    dispatchedEvents,
    getReloaded: () => reloaded,
    getLastFetch: () => lastFetch
  };
}

function sampleBookPayload(count = 6) {
  const words = [];
  for (let i = 1; i <= count; i += 1) {
    words.push({
      id: 'w' + i,
      word: 'word' + i,
      ipa: '/w' + i + '/',
      pos: 'n.',
      meanings: ['释义' + i],
      unit: 1,
      example: 'Example word' + i + ' sentence.',
      translation: '例句' + i,
      collocations: [],
      level: 1
    });
  }
  return {
    id: 'gaokao',
    words,
    units: [{ id: 1, title: '单元 1', en: 'UNIT 1', count }],
    wordIds: words.map(w => w.id),
    wordCount: count
  };
}

test('pushRemoteNow attaches a valid integrity checksum matching the serialized payload', async () => {
  let postedState = null;
  const ctx = createStoreSandbox({
    fetchHandler: async (url, init) => {
      if (!init || init.method !== 'POST') {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      postedState = JSON.parse(init.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, revision: postedState.meta.revision })
      };
    }
  });
  ctx.Store.loadBook('gaokao', sampleBookPayload(4));
  await ctx.Store.prepareRemote();
  ctx.Store.answerWord('w1', 'known', 4);
  const ok = await ctx.Store.pushRemoteNow();
  assert.equal(ok, true);
  assert.ok(postedState);
  assert.equal(ctx.StateIntegrity.verify(postedState).status, 'valid');
});

test('restoreRemoteState updates remoteRevision and preserves valid integrity checksum', async () => {
  const remoteState = {
    version: 3,
    profile: { activeBook: 'gaokao', dailyGoal: 20 },
    words: { w1: { seen: 1, stage: 1, due: '2026-12-04', books: ['gaokao'] } },
    activity: {},
    bookSeeds: {},
    meta: { schema: 3, revision: 5, updatedAt: '2026-12-03T00:00:00.000Z' }
  };
  const ctx = createStoreSandbox({
    fetchHandler: async () => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse(JSON.stringify(remoteState))
    })
  });
  ctx.Store.loadBook('gaokao', sampleBookPayload(4));
  const result = await ctx.Store.restoreRemoteState();
  assert.equal(result.ok, true);
  assert.equal(ctx.getReloaded(), true);
  const saved = JSON.parse(ctx.localStorage.getItem('shici.state.v1'));
  assert.equal(saved.meta.remoteRevision, 5);
  assert.equal(ctx.StateIntegrity.verify(saved).status, 'valid');
});

test('buildMixedQueue never returns duplicate word IDs when backfilling', () => {
  const ctx = createStoreSandbox();
  ctx.Store.loadBook('gaokao', sampleBookPayload(3));
  ctx.Store.answerWord('w1', 'again', 3);
  ctx.Store.answerWord('w2', 'known', 3);
  ctx.Store.answerWord('w3', 'known', 3);
  const queue = ctx.Store.buildMixedQueue(10);
  const ids = queue.map(item => item.id);
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 3);
});

test('getReviewForecast counts due words per day accurately in a single pass', () => {
  const ctx = createStoreSandbox();
  ctx.Store.loadBook('gaokao', sampleBookPayload(4));
  const today = ctx.Store.todayKey();
  const d1 = ctx.Store.addDays(today, 1);
  const d3 = ctx.Store.addDays(today, 3);
  const state = ctx.Store.getState();
  state.words.w1 = { seen: 1, due: d1 };
  state.words.w2 = { seen: 1, due: d1 };
  state.words.w3 = { seen: 1, due: d3 };
  state.words.w4 = { seen: 0, due: d1 };
  const forecast = ctx.Store.getReviewForecast(5);
  assert.equal(forecast.length, 5);
  assert.equal(forecast[0].due, 2);
  assert.equal(forecast[1].due, 0);
  assert.equal(forecast[2].due, 1);
  assert.equal(forecast[3].due, 0);
});

test('importState rejects oversized payloads, ignores prototype pollution keys, and survives backup write failure', () => {
  const ctx = createStoreSandbox({
    storage: {
      'shici.state.v1': '{"version":3}',
      'shici.state.v1.pre-import.1': 'old1',
      'shici.state.v1.pre-import.2': 'old2'
    },
    storageOptions: { failPrefix: 'shici.state.v1.pre-import.' }
  });
  assert.throws(() => ctx.Store.importState('x'.repeat(20 * 1024 * 1024 + 1)), /备份文件过大/);

  const raw = '{"version":3,"__proto__":{"polluted":true},"profile":{"dailyGoal":25,"activeBook":"gaokao"},"words":{"__proto__":{"bad":1},"w1":{"seen":1,"errorTypes":{"__proto__":9,"meaning_confusion":2}}},"activity":{}}';
  assert.equal(ctx.Store.importState(raw), true);
  assert.equal(({}).polluted, undefined);
  const imported = JSON.parse(ctx.localStorage.getItem('shici.state.v1'));
  assert.equal(imported.profile.dailyGoal, 25);
  assert.equal(imported.words.w1.errorTypes.meaning_confusion, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(imported.words, '__proto__'), false);
  assert.equal(ctx.StateIntegrity.verify(imported).status, 'valid');
});

test('progressPercent and updateProfile targetRetention remain consistent', () => {
  const ctx = createStoreSandbox();
  ctx.Store.loadBook('gaokao', sampleBookPayload(5));
  ctx.Store.updateProfile({ dailyGoal: 4, targetRetention: 0.92 });
  assert.equal(ctx.Store.getProfile().targetRetention, 0.92);
  ctx.Store.answerWord('w1', 'known', 5);
  assert.equal(ctx.Store.progressPercent(), 25);
  assert.equal(ctx.Store.progressPercent(), Math.round((ctx.Store.getOverview().todayUnique / 4) * 100));
});
