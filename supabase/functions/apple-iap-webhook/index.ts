/**
 * Supabase Edge Function: apple-iap-webhook
 *
 * Receives App Store Server Notifications V2 (renewals, refunds, revocations, expirations).
 * - Public endpoint (configure verify_jwt = false on Supabase gateway) authenticated strictly
 *   via Apple Root CA - G3 SHA-256 pin + full X.509 ECDSA chain + ES256 JWS signature verification.
 * - Verifies BOTH outer `signedPayload` and inner `data.signedTransactionInfo`.
 * - Updates `public.user_subscriptions` using `service_role` strictly server-side.
 */

const ALLOWED_BUNDLE_ID = 'com.shici.ios';

const PRODUCT_PLAN_MAP: Record<string, { planId: string; tier: 'pro'; durationDays: number }> = {
  'com.shici.ios.pro.monthly': { planId: 'pro_monthly', tier: 'pro', durationDays: 30 },
  'com.shici.ios.pro.semester': { planId: 'pro_semester', tier: 'pro', durationDays: 180 },
  'com.shici.ios.pro.yearly': { planId: 'pro_yearly', tier: 'pro', durationDays: 365 }
};

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Max-Age': '86400'
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

/**
 * Zero-dependency WebCrypto verifier for Apple StoreKit 2 JWS transactions.
 *
 * Verifies:
 * 1. Compact 3-part JWS (`header.payload.signature`) with `alg === "ES256"`.
 * 2. X.509 certificate chain (`x5c`) validity dates (`notBefore <= now <= notAfter`).
 * 3. Root certificate SHA-256 fingerprint pinned to Apple Root CA - G3 (official DER).
 * 4. Every X.509 signature link (`x5c[i]` signed by `x5c[i + 1]`) via ECDSA P-256 / P-384.
 * 5. Leaf `ES256` (IEEE P1363 64-byte) signature over `${headerB64}.${payloadB64}`.
 * 6. StoreKit 2 claims (`bundleId`, `productId`, `revocationDate`, `expiresDate`, `environment`, `appAccountToken`).
 */

const APPLE_ROOT_CA_G3_SHA256 =
  '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';

const OID_ECDSA_SHA256 = '1.2.840.10045.4.3.2';
const OID_ECDSA_SHA384 = '1.2.840.10045.4.3.3';
const OID_PRIME256V1 = '1.2.840.10045.3.1.7';
const OID_SECP384R1 = '1.3.132.0.34';

interface DerElement {
  tag: number;
  start: number;
  contentStart: number;
  end: number;
  content: Uint8Array;
  raw: Uint8Array;
}

interface ParsedX509Cert {
  raw: Uint8Array;
  tbsBytes: Uint8Array;
  signatureAlgOid: string;
  signatureDer: Uint8Array;
  notBeforeMs: number;
  notAfterMs: number;
  spkiBytes: Uint8Array;
  ecCurveOid: string;
}

interface AppleVerifyOptions {
  expectedBundleId: string;
  expectedProductId: string;
  expectedUserId?: string;
  trustedRootSha256s?: string[];
  allowXcodeEnvironment?: boolean;
  nowMs?: number;
}

type AppleVerifyResult =
  | {
      ok: true;
      payload: Record<string, unknown>;
      expiresAtIso: string;
      environment: string;
    }
  | {
      ok: false;
      code:
        | 'MALFORMED_JWS'
        | 'UNSUPPORTED_ALG'
        | 'INVALID_CERT_CHAIN'
        | 'CERT_EXPIRED'
        | 'UNTRUSTED_ROOT'
        | 'CHAIN_INVALID'
        | 'SIGNATURE_INVALID'
        | 'BUNDLE_MISMATCH'
        | 'PRODUCT_MISMATCH'
        | 'TRANSACTION_REVOKED'
        | 'SUBSCRIPTION_EXPIRED'
        | 'UNSUPPORTED_ENV'
        | 'ACCOUNT_MISMATCH';
      error: string;
      status: 400 | 403;
    };

function readDerElement(bytes: Uint8Array, offset: number): DerElement {
  if (offset + 2 > bytes.length) {
    throw new Error('Truncated DER header');
  }
  const tag = bytes[offset];
  const lenByte = bytes[offset + 1];
  let len = 0;
  let contentStart = offset + 2;

  if ((lenByte & 0x80) === 0) {
    len = lenByte;
  } else {
    const numOctets = lenByte & 0x7f;
    if (numOctets === 0 || numOctets > 4 || offset + 2 + numOctets > bytes.length) {
      throw new Error('Unsupported DER length');
    }
    for (let i = 0; i < numOctets; i += 1) {
      len = (len << 8) | bytes[offset + 2 + i];
    }
    contentStart = offset + 2 + numOctets;
  }

  const end = contentStart + len;
  if (len < 0 || end > bytes.length) {
    throw new Error('Truncated DER content');
  }

  return {
    tag,
    start: offset,
    contentStart,
    end,
    content: bytes.subarray(contentStart, end),
    raw: bytes.subarray(offset, end)
  };
}

function readDerChildren(container: DerElement): DerElement[] {
  const out: DerElement[] = [];
  let cursor = container.contentStart;
  const src = container.raw;
  const baseOffset = container.start;
  const localEnd = container.end - baseOffset;
  let localCursor = cursor - baseOffset;

  while (localCursor < localEnd) {
    const el = readDerElement(src, localCursor);
    out.push({
      tag: el.tag,
      start: baseOffset + el.start,
      contentStart: baseOffset + el.contentStart,
      end: baseOffset + el.end,
      content: el.content,
      raw: el.raw
    });
    localCursor = el.end;
  }
  return out;
}

function decodeOid(content: Uint8Array): string {
  if (content.length === 0) throw new Error('Empty OID');
  const first = content[0];
  const parts: number[] = [Math.floor(first / 40), first % 40];
  let value = 0;
  for (let i = 1; i < content.length; i += 1) {
    const b = content[i];
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) {
      parts.push(value);
      value = 0;
    }
  }
  return parts.join('.');
}

function decodeAsn1Time(el: DerElement): number {
  const text = new TextDecoder('ascii').decode(el.content).trim();
  if (el.tag === 0x17) {
    // UTCTime: YYMMDDHHMMSSZ
    const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text);
    if (!m) throw new Error('Invalid UTCTime');
    const yy = Number(m[1]);
    const year = yy >= 50 ? 1900 + yy : 2000 + yy;
    return Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  }
  if (el.tag === 0x18) {
    // GeneralizedTime: YYYYMMDDHHMMSSZ
    const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text);
    if (!m) throw new Error('Invalid GeneralizedTime');
    return Date.UTC(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6])
    );
  }
  throw new Error('Unexpected ASN.1 time tag');
}

function parseX509Certificate(raw: Uint8Array): ParsedX509Cert {
  const certSeq = readDerElement(raw, 0);
  if (certSeq.tag !== 0x30) throw new Error('Certificate is not a SEQUENCE');
  const top = readDerChildren(certSeq);
  if (top.length < 3) throw new Error('Invalid X.509 structure');

  const tbsEl = top[0];
  const sigAlgEl = top[1];
  const sigValEl = top[2];

  if (tbsEl.tag !== 0x30 || sigAlgEl.tag !== 0x30 || sigValEl.tag !== 0x03) {
    throw new Error('Invalid X.509 top-level elements');
  }

  const sigAlgParts = readDerChildren(sigAlgEl);
  if (sigAlgParts.length < 1 || sigAlgParts[0].tag !== 0x06) {
    throw new Error('Missing signature algorithm OID');
  }
  const signatureAlgOid = decodeOid(sigAlgParts[0].content);

  if (sigValEl.content.length < 2 || sigValEl.content[0] !== 0x00) {
    throw new Error('Invalid signature BIT STRING');
  }
  const signatureDer = sigValEl.content.subarray(1);

  const tbsChildren = readDerChildren(tbsEl);
  let idx = 0;
  // Optional version [0] EXPLICIT
  if (tbsChildren[0]?.tag === 0xa0) idx = 1;
  // serialNumber, signature, issuer, validity, subject, subjectPublicKeyInfo
  const validityEl = tbsChildren[idx + 3];
  const spkiEl = tbsChildren[idx + 5];
  if (!validityEl || validityEl.tag !== 0x30 || !spkiEl || spkiEl.tag !== 0x30) {
    throw new Error('Missing validity or SPKI in X.509');
  }

  const validityParts = readDerChildren(validityEl);
  if (validityParts.length < 2) throw new Error('Invalid validity sequence');
  const notBeforeMs = decodeAsn1Time(validityParts[0]);
  const notAfterMs = decodeAsn1Time(validityParts[1]);

  const spkiParts = readDerChildren(spkiEl);
  const pubAlgEl = spkiParts[0];
  if (!pubAlgEl || pubAlgEl.tag !== 0x30) throw new Error('Invalid SPKI algorithm');
  const pubAlgParts = readDerChildren(pubAlgEl);
  if (pubAlgParts.length < 2 || pubAlgParts[1].tag !== 0x06) {
    throw new Error('Expected EC named curve OID in SPKI');
  }
  const ecCurveOid = decodeOid(pubAlgParts[1].content);

  return {
    raw,
    tbsBytes: tbsEl.raw,
    signatureAlgOid,
    signatureDer,
    notBeforeMs,
    notAfterMs,
    spkiBytes: spkiEl.raw,
    ecCurveOid
  };
}

function derEcdsaSigToP1363(derSig: Uint8Array, coordSize: number): Uint8Array {
  const seq = readDerElement(derSig, 0);
  if (seq.tag !== 0x30) throw new Error('ECDSA DER sig is not SEQUENCE');
  const parts = readDerChildren(seq);
  if (parts.length !== 2 || parts[0].tag !== 0x02 || parts[1].tag !== 0x02) {
    throw new Error('Invalid ECDSA DER integers');
  }

  const writeFixed = (src: Uint8Array, out: Uint8Array, offset: number) => {
    let start = 0;
    while (start < src.length - 1 && src[start] === 0x00) start += 1;
    const trimmed = src.subarray(start);
    if (trimmed.length > coordSize) throw new Error('ECDSA integer exceeds curve size');
    out.set(trimmed, offset + (coordSize - trimmed.length));
  };

  const out = new Uint8Array(coordSize * 2);
  writeFixed(parts[0].content, out, 0);
  writeFixed(parts[1].content, out, coordSize);
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64UrlToBytes(segment: string): Uint8Array {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return base64ToBytes(normalized + pad);
}

function bytesToJson(bytes: Uint8Array): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', toArrayBuffer(bytes)));
  return Array.from(digest)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function curveParams(curveOid: string): { namedCurve: 'P-256' | 'P-384'; coordSize: number } | null {
  if (curveOid === OID_PRIME256V1) return { namedCurve: 'P-256', coordSize: 32 };
  if (curveOid === OID_SECP384R1) return { namedCurve: 'P-384', coordSize: 48 };
  return null;
}

function sigHashName(sigAlgOid: string): 'SHA-256' | 'SHA-384' | null {
  if (sigAlgOid === OID_ECDSA_SHA256) return 'SHA-256';
  if (sigAlgOid === OID_ECDSA_SHA384) return 'SHA-384';
  return null;
}

async function verifyAppleStoreKitJws(
  jws: string,
  options: AppleVerifyOptions
): Promise<AppleVerifyResult> {
  const trimmed = (jws || '').trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return {
      ok: false,
      code: 'MALFORMED_JWS',
      error: '缺少有效的 StoreKit 2 交易凭证。',
      status: 400
    };
  }

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  let jwsSignature: Uint8Array;
  try {
    header = bytesToJson(base64UrlToBytes(parts[0]));
    payload = bytesToJson(base64UrlToBytes(parts[1]));
    jwsSignature = base64UrlToBytes(parts[2]);
  } catch {
    return {
      ok: false,
      code: 'MALFORMED_JWS',
      error: '无法解析交易凭证内容。',
      status: 400
    };
  }

  if (header.alg !== 'ES256') {
    return {
      ok: false,
      code: 'UNSUPPORTED_ALG',
      error: '不支持的交易签名算法。',
      status: 403
    };
  }

  const x5cRaw = header.x5c;
  if (!Array.isArray(x5cRaw) || x5cRaw.length < 2 || x5cRaw.length > 5) {
    return {
      ok: false,
      code: 'INVALID_CERT_CHAIN',
      error: '交易凭证缺少完整的证书链。',
      status: 403
    };
  }

  const nowMs = options.nowMs ?? Date.now();
  const certs: ParsedX509Cert[] = [];
  for (const item of x5cRaw) {
    if (typeof item !== 'string' || !item.trim()) {
      return {
        ok: false,
        code: 'INVALID_CERT_CHAIN',
        error: '交易证书链格式无效。',
        status: 403
      };
    }
    try {
      const der = base64ToBytes(item.trim());
      const cert = parseX509Certificate(der);
      if (nowMs < cert.notBeforeMs || nowMs > cert.notAfterMs) {
        return {
          ok: false,
          code: 'CERT_EXPIRED',
          error: '交易签名证书已过期或尚未生效。',
          status: 403
        };
      }
      certs.push(cert);
    } catch {
      return {
        ok: false,
        code: 'INVALID_CERT_CHAIN',
        error: '无法解析交易签名证书。',
        status: 403
      };
    }
  }

  const trustedRoots = (options.trustedRootSha256s ?? [APPLE_ROOT_CA_G3_SHA256]).map((h) =>
    h.replace(/:/g, '').toLowerCase()
  );
  const rootFingerprint = await sha256Hex(certs[certs.length - 1].raw);
  if (!trustedRoots.includes(rootFingerprint)) {
    return {
      ok: false,
      code: 'UNTRUSTED_ROOT',
      error: '交易凭证根证书不受信任（非 Apple Root CA - G3）。',
      status: 403
    };
  }

  // Verify every link in the X.509 certificate chain: certs[i] signed by certs[i + 1]
  for (let i = 0; i < certs.length - 1; i += 1) {
    const child = certs[i];
    const issuer = certs[i + 1];
    const curve = curveParams(issuer.ecCurveOid);
    const hash = sigHashName(child.signatureAlgOid);
    if (!curve || !hash) {
      return {
        ok: false,
        code: 'CHAIN_INVALID',
        error: '证书链使用了不支持的椭圆曲线或摘要算法。',
        status: 403
      };
    }
    try {
      const issuerKey = await crypto.subtle.importKey(
        'spki',
        toArrayBuffer(issuer.spkiBytes),
        { name: 'ECDSA', namedCurve: curve.namedCurve },
        false,
        ['verify']
      );
      const sigP1363 = derEcdsaSigToP1363(child.signatureDer, curve.coordSize);
      const valid = await crypto.subtle.verify(
        { name: 'ECDSA', hash },
        issuerKey,
        toArrayBuffer(sigP1363),
        toArrayBuffer(child.tbsBytes)
      );
      if (!valid) {
        return {
          ok: false,
          code: 'CHAIN_INVALID',
          error: '交易凭证证书链验签失败。',
          status: 403
        };
      }
    } catch {
      return {
        ok: false,
        code: 'CHAIN_INVALID',
        error: '交易凭证证书链校验异常。',
        status: 403
      };
    }
  }

  // Verify JWS ES256 signature using leaf certificate public key (must be P-256 + 64-byte P1363)
  const leafCurve = curveParams(certs[0].ecCurveOid);
  if (!leafCurve || leafCurve.namedCurve !== 'P-256' || jwsSignature.byteLength !== 64) {
    return {
      ok: false,
      code: 'SIGNATURE_INVALID',
      error: '交易签名长度或密钥曲线无效。',
      status: 403
    };
  }

  try {
    const leafKey = await crypto.subtle.importKey(
      'spki',
      toArrayBuffer(certs[0].spkiBytes),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const jwsValid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      leafKey,
      toArrayBuffer(jwsSignature),
      toArrayBuffer(signingInput)
    );
    if (!jwsValid) {
      return {
        ok: false,
        code: 'SIGNATURE_INVALID',
        error: 'Apple 交易签名校验失败，已拒绝伪造或篡改凭证。',
        status: 403
      };
    }
  } catch {
    return {
      ok: false,
      code: 'SIGNATURE_INVALID',
      error: 'Apple 交易签名校验异常。',
      status: 403
    };
  }

  // Validate StoreKit 2 claims
  if (payload.bundleId !== options.expectedBundleId) {
    return {
      ok: false,
      code: 'BUNDLE_MISMATCH',
      error: '交易凭证与应用 Bundle ID 不匹配。',
      status: 403
    };
  }

  if (payload.productId !== options.expectedProductId) {
    return {
      ok: false,
      code: 'PRODUCT_MISMATCH',
      error: '交易凭证与订阅商品编号不匹配。',
      status: 403
    };
  }

  if (payload.revocationDate !== undefined && payload.revocationDate !== null && Number(payload.revocationDate) > 0) {
    return {
      ok: false,
      code: 'TRANSACTION_REVOKED',
      error: '该订阅交易已被 Apple 退款或撤销。',
      status: 403
    };
  }

  const rawExpiresMs = Number(payload.expiresDate || 0);
  if (!Number.isFinite(rawExpiresMs) || rawExpiresMs <= nowMs) {
    return {
      ok: false,
      code: 'SUBSCRIPTION_EXPIRED',
      error: '该订阅交易已过期。',
      status: 400
    };
  }

  const environment = typeof payload.environment === 'string' ? payload.environment : '';
  const allowedEnvs = options.allowXcodeEnvironment
    ? new Set(['Production', 'Sandbox', 'Xcode'])
    : new Set(['Production', 'Sandbox']);
  if (!allowedEnvs.has(environment)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_ENV',
      error: '不允许的 StoreKit 交易环境。',
      status: 403
    };
  }

  if (
    typeof payload.appAccountToken === 'string' &&
    payload.appAccountToken.trim() &&
    options.expectedUserId &&
    payload.appAccountToken.trim().toLowerCase() !== options.expectedUserId.trim().toLowerCase()
  ) {
    return {
      ok: false,
      code: 'ACCOUNT_MISMATCH',
      error: '该 Apple 订阅已绑定其他拾词账号。',
      status: 403
    };
  }

  return {
    ok: true,
    payload,
    expiresAtIso: new Date(rawExpiresMs).toISOString(),
    environment
  };
}


async function verifyAppleSignedJwsPayload(
  jws: string,
  trustedRootSha256s: string[] = [APPLE_ROOT_CA_G3_SHA256],
  nowMs: number = Date.now()
): Promise<{ ok: true; payload: Record<string, unknown> } | { ok: false; status: 400 | 403; code: string; error: string }> {
  const parts = (jws || '').trim().split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return { ok: false, status: 400, code: 'MALFORMED_JWS', error: 'Invalid JWS structure' };
  }
  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  let jwsSig: Uint8Array;
  try {
    header = bytesToJson(base64UrlToBytes(parts[0]));
    payload = bytesToJson(base64UrlToBytes(parts[1]));
    jwsSig = base64UrlToBytes(parts[2]);
  } catch {
    return { ok: false, status: 400, code: 'MALFORMED_JWS', error: 'Unable to parse JWS' };
  }
  if (header.alg !== 'ES256') {
    return { ok: false, status: 403, code: 'UNSUPPORTED_ALG', error: 'Unsupported JWS alg' };
  }
  const x5cRaw = header.x5c;
  if (!Array.isArray(x5cRaw) || x5cRaw.length < 2 || x5cRaw.length > 5) {
    return { ok: false, status: 403, code: 'INVALID_CERT_CHAIN', error: 'Missing x5c chain' };
  }
  const certs: ParsedX509Cert[] = [];
  for (const item of x5cRaw) {
    if (typeof item !== 'string' || !item.trim()) {
      return { ok: false, status: 403, code: 'INVALID_CERT_CHAIN', error: 'Invalid x5c entry' };
    }
    try {
      const cert = parseX509Certificate(base64ToBytes(item.trim()));
      if (nowMs < cert.notBeforeMs || nowMs > cert.notAfterMs) {
        return { ok: false, status: 403, code: 'CERT_EXPIRED', error: 'Certificate expired' };
      }
      certs.push(cert);
    } catch {
      return { ok: false, status: 403, code: 'INVALID_CERT_CHAIN', error: 'Certificate parse error' };
    }
  }
  const normalizedRoots = trustedRootSha256s.map((h) => h.replace(/:/g, '').toLowerCase());
  const rootFp = await sha256Hex(certs[certs.length - 1].raw);
  if (!normalizedRoots.includes(rootFp)) {
    return { ok: false, status: 403, code: 'UNTRUSTED_ROOT', error: 'Root CA not trusted' };
  }
  for (let i = 0; i < certs.length - 1; i += 1) {
    const child = certs[i];
    const issuer = certs[i + 1];
    const curve = curveParams(issuer.ecCurveOid);
    const hash = sigHashName(child.signatureAlgOid);
    if (!curve || !hash) {
      return { ok: false, status: 403, code: 'CHAIN_INVALID', error: 'Unsupported chain curve/hash' };
    }
    try {
      const issuerKey = await crypto.subtle.importKey(
        'spki',
        toArrayBuffer(issuer.spkiBytes),
        { name: 'ECDSA', namedCurve: curve.namedCurve },
        false,
        ['verify']
      );
      const sigP1363 = derEcdsaSigToP1363(child.signatureDer, curve.coordSize);
      const ok = await crypto.subtle.verify(
        { name: 'ECDSA', hash },
        issuerKey,
        toArrayBuffer(sigP1363),
        toArrayBuffer(child.tbsBytes)
      );
      if (!ok) return { ok: false, status: 403, code: 'CHAIN_INVALID', error: 'Chain verify failed' };
    } catch {
      return { ok: false, status: 403, code: 'CHAIN_INVALID', error: 'Chain verify error' };
    }
  }
  const leafCurve = curveParams(certs[0].ecCurveOid);
  if (!leafCurve || leafCurve.namedCurve !== 'P-256' || jwsSig.byteLength !== 64) {
    return { ok: false, status: 403, code: 'SIGNATURE_INVALID', error: 'Invalid leaf sig format' };
  }
  try {
    const leafKey = await crypto.subtle.importKey(
      'spki',
      toArrayBuffer(certs[0].spkiBytes),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      leafKey,
      toArrayBuffer(jwsSig),
      toArrayBuffer(signingInput)
    );
    if (!ok) return { ok: false, status: 403, code: 'SIGNATURE_INVALID', error: 'JWS signature invalid' };
  } catch {
    return { ok: false, status: 403, code: 'SIGNATURE_INVALID', error: 'JWS signature error' };
  }
  return { ok: true, payload };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return jsonResponse(405, { ok: false, error: 'Method Not Allowed' });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON body' });
  }

  const signedPayload = typeof body.signedPayload === 'string' ? body.signedPayload.trim() : '';
  if (!signedPayload) {
    return jsonResponse(400, { ok: false, error: 'Missing signedPayload' });
  }

  const outer = await verifyAppleSignedJwsPayload(signedPayload);
  if (!outer.ok) {
    return jsonResponse(outer.status, { ok: false, code: outer.code, error: outer.error });
  }

  const notificationType = String(outer.payload.notificationType || '').trim();
  const data = (outer.payload.data || {}) as Record<string, unknown>;
  const bundleId = String(data.bundleId || '').trim();
  if (bundleId && bundleId !== ALLOWED_BUNDLE_ID) {
    return jsonResponse(403, { ok: false, error: 'Bundle ID mismatch' });
  }

  const signedTx = typeof data.signedTransactionInfo === 'string' ? data.signedTransactionInfo.trim() : '';
  if (!signedTx) {
    return jsonResponse(200, { ok: true, ignored: true, reason: 'no_transaction_info', notificationType });
  }

  const inner = await verifyAppleSignedJwsPayload(signedTx);
  if (!inner.ok) {
    return jsonResponse(inner.status, { ok: false, code: inner.code, error: inner.error });
  }

  const tx = inner.payload;
  if (tx.bundleId !== ALLOWED_BUNDLE_ID) {
    return jsonResponse(403, { ok: false, error: 'Transaction bundle ID mismatch' });
  }

  const productId = String(tx.productId || '').trim();
  const plan = PRODUCT_PLAN_MAP[productId];
  if (!plan) {
    return jsonResponse(200, { ok: true, ignored: true, reason: 'unknown_product', productId });
  }

  const userId = typeof tx.appAccountToken === 'string' ? tx.appAccountToken.trim().toLowerCase() : '';
  if (!UUID_RE.test(userId)) {
    return jsonResponse(200, { ok: true, ignored: true, reason: 'missing_app_account_token' });
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse(503, { ok: false, error: 'Server DB unavailable' });
  }

  const nowIso = new Date().toISOString();
  const headers = {
    Authorization: `Bearer ${serviceKey}`,
    apikey: serviceKey,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal'
  };

  if (notificationType === 'REFUND' || notificationType === 'REVOKE') {
    const r = await fetch(`${supabaseUrl}/rest/v1/user_subscriptions?user_id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'cancelled', expires_at: nowIso, updated_at: nowIso })
    });
    if (!r.ok) return jsonResponse(500, { ok: false, error: `DB patch failed (${r.status})` });
    return jsonResponse(200, { ok: true, action: 'cancelled', notificationType });
  }

  if (notificationType === 'EXPIRED' || notificationType === 'GRACE_PERIOD_EXPIRED') {
    const r = await fetch(`${supabaseUrl}/rest/v1/user_subscriptions?user_id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'expired', expires_at: nowIso, updated_at: nowIso })
    });
    if (!r.ok) return jsonResponse(500, { ok: false, error: `DB patch failed (${r.status})` });
    return jsonResponse(200, { ok: true, action: 'expired', notificationType });
  }

  if (
    notificationType === 'SUBSCRIBED' ||
    notificationType === 'DID_RENEW' ||
    notificationType === 'OFFER_REDEEMED' ||
    notificationType === 'DID_CHANGE_RENEWAL_STATUS'
  ) {
    const rawExpiresMs = Number(tx.expiresDate || 0);
    if (!Number.isFinite(rawExpiresMs) || rawExpiresMs <= Date.now()) {
      return jsonResponse(200, { ok: true, ignored: true, reason: 'already_expired' });
    }
    const expiresAtIso = new Date(rawExpiresMs).toISOString();
    const r = await fetch(`${supabaseUrl}/rest/v1/user_subscriptions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        user_id: userId,
        tier: plan.tier,
        plan_id: plan.planId,
        status: 'active',
        started_at: nowIso,
        expires_at: expiresAtIso,
        source: 'apple_iap',
        updated_at: nowIso
      })
    });
    if (!r.ok) return jsonResponse(500, { ok: false, error: `DB upsert failed (${r.status})` });
    return jsonResponse(200, { ok: true, action: 'activated', notificationType, expiresAt: expiresAtIso });
  }

  return jsonResponse(200, { ok: true, ignored: true, notificationType });
});
