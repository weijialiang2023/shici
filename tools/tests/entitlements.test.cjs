const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(ROOT, 'js/domain/entitlements.js'), 'utf8');

function toBase64Url(bytes) {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    }
  };
}

function createSandbox(options = {}) {
  const localStorage = createMemoryStorage(options.storage || {});
  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    TextDecoder,
    TextEncoder,
    Uint8Array,
    atob: str => Buffer.from(str, 'base64').toString('binary'),
    btoa: str => Buffer.from(str, 'binary').toString('base64'),
    crypto: options.crypto || webcrypto,
    localStorage,
    location: { hostname: options.hostname || 'example.com' }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox, { filename: 'js/domain/entitlements.js' });
  return { entitlements: sandbox.ShiciEntitlements, localStorage };
}

test('verifyLicense rejects malformed tokens cleanly', async () => {
  const { entitlements } = createSandbox();
  await assert.rejects(() => entitlements.verifyLicense(''), /授权码格式不正确/);
  await assert.rejects(() => entitlements.verifyLicense('onlyonepart'), /授权码格式不正确/);
  await assert.rejects(() => entitlements.verifyLicense('!!!.@@@'), /授权码格式不正确/);
  const notJson = toBase64Url(Buffer.from('not-json')) + '.' + toBase64Url(Buffer.from('sig'));
  await assert.rejects(() => entitlements.verifyLicense(notJson), /授权码格式不正确/);
});

test('verifyLicense rejects wrong product, malformed expiresAt, and expired tokens', async () => {
  const { entitlements } = createSandbox();
  const wrongProduct = toBase64Url(Buffer.from(JSON.stringify({ v: 1, product: 'other' }))) + '.YQ';
  await assert.rejects(() => entitlements.verifyLicense(wrongProduct), /授权码不属于记忆墙打印包/);

  const badDate = toBase64Url(Buffer.from(JSON.stringify({
    v: 1,
    product: 'memory-wall',
    expiresAt: 'not-a-real-date'
  }))) + '.YQ';
  await assert.rejects(() => entitlements.verifyLicense(badDate), /授权码已过期/);

  const expired = toBase64Url(Buffer.from(JSON.stringify({
    v: 1,
    product: 'memory-wall',
    expiresAt: '2020-01-01T00:00:00.000Z'
  }))) + '.YQ';
  await assert.rejects(() => entitlements.verifyLicense(expired), /授权码已过期/);
});

test('verifyLicense validates real ECDSA P-256 signatures and rejects tampering', async () => {
  const keyPair = await webcrypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const customCrypto = {
    subtle: {
      importKey: async () => keyPair.publicKey,
      verify: (algo, key, sig, data) => webcrypto.subtle.verify(algo, key, sig, data)
    }
  };
  const { entitlements, localStorage } = createSandbox({ crypto: customCrypto });
  const payloadBytes = Buffer.from(JSON.stringify({
    v: 1,
    product: 'memory-wall',
    subject: 'user-1',
    expiresAt: '2099-01-01T00:00:00.000Z'
  }));
  const sigBuffer = await webcrypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    keyPair.privateKey,
    payloadBytes
  );
  const token = toBase64Url(payloadBytes) + '.' + toBase64Url(new Uint8Array(sigBuffer));

  const activated = await entitlements.activate(token);
  assert.equal(activated.unlocked, true);
  assert.equal(activated.subject, 'user-1');
  assert.equal(entitlements.isUnlocked('memory-wall'), true);
  assert.equal(localStorage.getItem('shici.license.memory-wall.v1'), token);

  const tampered = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');
  await assert.rejects(() => entitlements.verifyLicense(tampered), /授权码签名无效/);

  entitlements.clearLicense();
  assert.equal(entitlements.isUnlocked('memory-wall'), false);
});

test('localTestUnlocked only applies on localhost or 127.0.0.1', async () => {
  const remote = createSandbox({
    hostname: 'weijialiang2023.github.io',
    storage: { 'shici.license.test.memory-wall.v1': '1' }
  });
  await remote.entitlements.initialize();
  assert.equal(remote.entitlements.isUnlocked('memory-wall'), false);

  const local = createSandbox({
    hostname: '127.0.0.1',
    storage: { 'shici.license.test.memory-wall.v1': '1' }
  });
  await local.entitlements.initialize();
  assert.equal(local.entitlements.isUnlocked('memory-wall'), true);
  assert.equal(local.entitlements.getStatus().source, 'local-test');
});
