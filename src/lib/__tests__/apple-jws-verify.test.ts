import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APPLE_ROOT_CA_G3_SHA256,
  verifyAppleStoreKitJws
} from '../appleJwsVerify';

function b64url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

describe('Apple StoreKit 2 JWS & X.509 certificate chain verifier', () => {
  let tmpDir = '';
  let rootSha256 = '';
  let x5cValid: string[] = [];
  let x5cBroken: string[] = [];
  let leafKeyPem = '';

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shici-apple-jws-'));
    const p = (name: string) => path.join(tmpDir, name);

    // Generate Root CA (secp384r1 / P-384, SHA-384) — mirrors Apple Root CA - G3
    execFileSync('openssl', ['ecparam', '-name', 'secp384r1', '-genkey', '-noout', '-out', p('root.key')]);
    execFileSync('openssl', [
      'req', '-new', '-x509', '-sha384', '-days', '365',
      '-key', p('root.key'), '-out', p('root.crt'),
      '-subj', '/CN=Test Apple Root CA - G3/O=Apple Inc./C=US'
    ]);
    execFileSync('openssl', ['x509', '-in', p('root.crt'), '-outform', 'DER', '-out', p('root.der')]);

    // Generate Intermediate CA (prime256v1 / P-256, signed by Root CA with SHA-384)
    execFileSync('openssl', ['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', p('inter.key')]);
    execFileSync('openssl', [
      'req', '-new', '-key', p('inter.key'), '-out', p('inter.csr'),
      '-subj', '/CN=Test WWDR Inter/O=Apple Inc./C=US'
    ]);
    execFileSync('openssl', [
      'x509', '-req', '-sha384', '-days', '365',
      '-in', p('inter.csr'), '-CA', p('root.crt'), '-CAkey', p('root.key'),
      '-CAcreateserial', '-out', p('inter.crt')
    ]);
    execFileSync('openssl', ['x509', '-in', p('inter.crt'), '-outform', 'DER', '-out', p('inter.der')]);

    // Generate Leaf Signer (prime256v1 / P-256, signed by Intermediate CA with SHA-256)
    execFileSync('openssl', ['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', p('leaf.key')]);
    execFileSync('openssl', [
      'req', '-new', '-key', p('leaf.key'), '-out', p('leaf.csr'),
      '-subj', '/CN=Test StoreKit Leaf/O=Apple Inc./C=US'
    ]);
    execFileSync('openssl', [
      'x509', '-req', '-sha256', '-days', '365',
      '-in', p('leaf.csr'), '-CA', p('inter.crt'), '-CAkey', p('inter.key'),
      '-CAcreateserial', '-out', p('leaf.crt')
    ]);
    execFileSync('openssl', ['x509', '-in', p('leaf.crt'), '-outform', 'DER', '-out', p('leaf.der')]);

    // Generate Rogue self-signed Leaf cert (for broken chain test)
    execFileSync('openssl', [
      'req', '-new', '-x509', '-sha256', '-days', '365',
      '-key', p('leaf.key'), '-out', p('rogue.crt'),
      '-subj', '/CN=Rogue Leaf/O=Evil/C=US'
    ]);
    execFileSync('openssl', ['x509', '-in', p('rogue.crt'), '-outform', 'DER', '-out', p('rogue.der')]);

    const rootDer = fs.readFileSync(p('root.der'));
    const interDer = fs.readFileSync(p('inter.der'));
    const leafDer = fs.readFileSync(p('leaf.der'));
    const rogueDer = fs.readFileSync(p('rogue.der'));

    rootSha256 = crypto.createHash('sha256').update(rootDer).digest('hex');
    x5cValid = [leafDer.toString('base64'), interDer.toString('base64'), rootDer.toString('base64')];
    x5cBroken = [rogueDer.toString('base64'), interDer.toString('base64'), rootDer.toString('base64')];
    leafKeyPem = fs.readFileSync(p('leaf.key'), 'utf8');
  });

  afterAll(() => {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function signJws(payload: Record<string, unknown>, x5c = x5cValid): string {
    const header = { alg: 'ES256', x5c };
    const h = b64url(JSON.stringify(header));
    const p = b64url(JSON.stringify(payload));
    const sig = crypto.sign('sha256', Buffer.from(`${h}.${p}`, 'ascii'), {
      key: leafKeyPem,
      dsaEncoding: 'ieee-p1363'
    });
    return `${h}.${p}.${b64url(sig)}`;
  }

  const basePayload = () => ({
    bundleId: 'com.shici.ios',
    productId: 'com.shici.ios.pro.monthly',
    environment: 'Production',
    expiresDate: Date.now() + 30 * 86400_000,
    appAccountToken: '11111111-2222-3333-4444-555555555555'
  });

  it('accepts a cryptographically valid ES256 JWS chained to a pinned P-384 root CA', async () => {
    const jws = signJws(basePayload());
    const res = await verifyAppleStoreKitJws(jws, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly',
      expectedUserId: '11111111-2222-3333-4444-555555555555',
      trustedRootSha256s: [rootSha256]
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.environment).toBe('Production');
      expect(Date.parse(res.expiresAtIso)).toBeGreaterThan(Date.now());
    }
  });

  it('rejects a tampered payload with SIGNATURE_INVALID', async () => {
    const jws = signJws(basePayload());
    const [h, , s] = jws.split('.');
    const forgedPayload = b64url(JSON.stringify({ ...basePayload(), expiresDate: Date.now() + 3650 * 86400_000 }));
    const res = await verifyAppleStoreKitJws(`${h}.${forgedPayload}.${s}`, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly',
      trustedRootSha256s: [rootSha256]
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('SIGNATURE_INVALID');
  });

  it('rejects non-Apple roots when pinned to the real Apple Root CA - G3 fingerprint', async () => {
    const jws = signJws(basePayload());
    const res = await verifyAppleStoreKitJws(jws, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly'
    });
    expect(APPLE_ROOT_CA_G3_SHA256).toHaveLength(64);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('UNTRUSTED_ROOT');
  });

  it('rejects broken certificate chains with CHAIN_INVALID', async () => {
    const jws = signJws(basePayload(), x5cBroken);
    const res = await verifyAppleStoreKitJws(jws, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly',
      trustedRootSha256s: [rootSha256]
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('CHAIN_INVALID');
  });

  it('rejects revoked and expired transactions cleanly', async () => {
    const revokedJws = signJws({ ...basePayload(), revocationDate: Date.now() - 1000 });
    const r1 = await verifyAppleStoreKitJws(revokedJws, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly',
      trustedRootSha256s: [rootSha256]
    });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.code).toBe('TRANSACTION_REVOKED');

    const expiredJws = signJws({ ...basePayload(), expiresDate: Date.now() - 60_000 });
    const r2 = await verifyAppleStoreKitJws(expiredJws, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly',
      trustedRootSha256s: [rootSha256]
    });
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.code).toBe('SUBSCRIPTION_EXPIRED');
  });

  it('rejects bundleId/appAccountToken mismatch and gates Xcode environment behind flag', async () => {
    const wrongBundle = signJws({ ...basePayload(), bundleId: 'com.evil.fake' });
    const r1 = await verifyAppleStoreKitJws(wrongBundle, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly',
      trustedRootSha256s: [rootSha256]
    });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.code).toBe('BUNDLE_MISMATCH');

    const wrongAcct = signJws({ ...basePayload(), appAccountToken: '99999999-9999-9999-9999-999999999999' });
    const r2 = await verifyAppleStoreKitJws(wrongAcct, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly',
      expectedUserId: '11111111-2222-3333-4444-555555555555',
      trustedRootSha256s: [rootSha256]
    });
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.code).toBe('ACCOUNT_MISMATCH');

    const xcodeJws = signJws({ ...basePayload(), environment: 'Xcode' });
    const r3 = await verifyAppleStoreKitJws(xcodeJws, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly',
      trustedRootSha256s: [rootSha256]
    });
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.code).toBe('UNSUPPORTED_ENV');

    const r4 = await verifyAppleStoreKitJws(xcodeJws, {
      expectedBundleId: 'com.shici.ios',
      expectedProductId: 'com.shici.ios.pro.monthly',
      trustedRootSha256s: [rootSha256],
      allowXcodeEnvironment: true
    });
    expect(r4.ok).toBe(true);
  });
});
