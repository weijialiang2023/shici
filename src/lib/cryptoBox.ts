/**
 * Client-side AES-256-GCM encryption envelope using native Web Crypto API (`crypto.subtle`).
 * Zero external dependencies; works identically in browsers, Tauri WebView, and Node 20+.
 */

export interface EncryptedPayload {
  encrypted: true;
  v: 1;
  alg: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: 100000;
  salt: string;
  iv: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buf = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedPayload(value: unknown): value is EncryptedPayload {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    obj.encrypted === true &&
    obj.v === 1 &&
    obj.alg === 'AES-GCM' &&
    obj.kdf === 'PBKDF2-SHA256' &&
    typeof obj.salt === 'string' &&
    typeof obj.iv === 'string' &&
    typeof obj.ciphertext === 'string'
  );
}

export async function encryptJsonWithPassphrase(
  data: unknown,
  passphrase: string
): Promise<EncryptedPayload> {
  const secret = passphrase.trim();
  if (secret.length < 6) {
    throw new Error('加密口令至少需要 6 位字符。');
  }
  const saltBuf = new ArrayBuffer(SALT_BYTES);
  const salt = new Uint8Array(saltBuf);
  const ivBuf = new ArrayBuffer(IV_BYTES);
  const iv = new Uint8Array(ivBuf);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(secret, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintext
  );

  return {
    encrypted: true,
    v: 1,
    alg: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf))
  };
}

export async function decryptJsonWithPassphrase<T>(
  payload: EncryptedPayload,
  passphrase: string
): Promise<T> {
  const secret = passphrase.trim();
  if (secret.length < 6) {
    throw new Error('请输入至少 6 位同步口令。');
  }
  try {
    const salt = base64ToBytes(payload.salt);
    const iv = base64ToBytes(payload.iv);
    const ciphertext = base64ToBytes(payload.ciphertext);
    const key = await deriveAesKey(secret, salt);
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );
    const text = new TextDecoder().decode(plainBuf);
    return JSON.parse(text) as T;
  } catch {
    throw new Error('同步口令错误或云端密文已损坏，无法解密。');
  }
}
