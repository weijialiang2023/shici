const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../..');

function loadUI(storeStub = {}) {
  const words = storeStub.words || [];
  const units = storeStub.units || [{ id: 1, title: '核心 01', en: 'CORE 01', icon: 'book', accent: '#315A4A', tint: '#E5EADF' }];
  const Store = Object.assign({
    words,
    units,
    getRecord: () => null,
    getStatus: () => 'new',
    getDueLabel: () => '—',
    todayKey: () => '2026-12-03',
    getBookMeta: () => ({ id: 'wenyan', title: '文言精讲 120', count: words.length, coverMark: '精', accent: '#8B5B65', tint: '#EFDFE1' }),
    getBookProgress: () => ({ seen: 0, mastered: 0 }),
    getUnit: id => units.find(u => u.id === id) || null,
    getWord: id => words.find(w => w.id === id) || null,
    dueForSelfRating: () => ({ label: '明天' }),
    unitStats: () => ({ total: words.length, seen: 0, mastered: 0, progress: 0 })
  }, storeStub);

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Store,
    location: { protocol: 'http:', hostname: '127.0.0.1' },
    document: { documentElement: { dataset: { theme: 'light' } } }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  for (const file of ['js/data.js', 'js/ui.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  }
  return sandbox.UI;
}

test('highlight and blankExample support both English stems and CJK characters', () => {
  const UI = loadUI();
  assert.equal(
    UI.helpers.highlight('爱其子，择师而教之。', '爱'),
    '<mark>爱</mark>其子，择师而教之。'
  );
  assert.equal(
    UI.helpers.highlight('She abandoned the plan.', 'abandon'),
    'She <mark>abandoned</mark> the plan.'
  );
  assert.equal(
    UI.helpers.blankExample('He lost his balance.', 'balance'),
    'He lost his <span class="blank">＿＿＿＿</span>.'
  );
});

test('renderLibrary never prints 0 个拓展义项 and formats non-zero counts cleanly', () => {
  const words = [
    { id: 'w1', word: 'alpha', ipa: '/a/', pos: 'n.', meanings: ['甲'], unit: 1 },
    { id: 'w2', word: 'beta', ipa: '/b/', pos: 'n.', meanings: ['乙', '丙', '丁'], unit: 1 }
  ];
  const UI = loadUI({ words });
  const html = UI.renderLibrary({
    overview: { totalSeen: 0, totalWords: 2 },
    list: words,
    total: 2,
    hasMore: false,
    counts: { all: 2, new: 2, learning: 0, mastered: 0, weak: 0, favorite: 0, due: 0 },
    query: '',
    status: 'all',
    unit: 'all'
  });
  assert.equal(html.includes('0 个拓展义项'), false);
  assert.equal(html.includes('乙；丙 · 1 个拓展义项'), true);
});

test('renderBooks accurately describes 文言精讲 120 without referencing 英语精讲 120', () => {
  const UI = loadUI();
  const html = UI.renderBooks({ activeId: 'gaokao', loadingId: null });
  assert.equal(html.includes('英语精讲 120'), false);
  assert.equal(html.includes('文言精讲 120'), true);
});

test('renderSession avoids duplicate <main> landmarks and duplicate 中文 pos badges', () => {
  const zhWord = {
    id: 'wy_爱',
    word: '爱',
    ipa: 'ài',
    pos: '核心实词',
    meanings: ['喜爱，关爱'],
    unit: 1,
    example: '爱其子，择师而教之。',
    translation: '爱自己的孩子，选择老师来教他。',
    lang: 'zh'
  };
  const UI = loadUI({ words: [zhWord] });
  const html = UI.renderSession({
    type: 'daily',
    phase: 'cards',
    queue: [{ id: 'wy_爱', kind: 'new' }],
    index: 0,
    revealed: true,
    attempts: 0,
    outcomes: {},
    repeatMap: {},
    overviewToday: 0,
    goal: 20,
    completed: false
  });
  assert.equal(html.includes('<main'), false);
  assert.equal(html.includes('meaning-line__pos'), false);
  assert.equal(html.includes('<mark>爱</mark>其子'), true);
});
