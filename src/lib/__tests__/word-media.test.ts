import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchWikimediaSummary,
  fetchWordImageWithFallback,
  getWordImageProviders,
  isRemoteImageCircuitOpen,
  registerWordImageProvider,
  resetRemoteImageCircuit,
  resetWordImageProviders,
  type WordImageProvider
} from '../wordMedia';

describe('wordMedia pluggable image providers', () => {
  afterEach(() => {
    resetWordImageProviders();
    vi.restoreAllMocks();
  });

  it('falls back cleanly to next provider when primary returns null or throws', async () => {
    const p1: WordImageProvider = {
      id: 'fail_1',
      label: 'Fail 1',
      fetchImage: vi.fn().mockRejectedValue(new Error('network error'))
    };
    const p2: WordImageProvider = {
      id: 'empty_2',
      label: 'Empty 2',
      fetchImage: vi.fn().mockResolvedValue(null)
    };
    const p3: WordImageProvider = {
      id: 'ok_3',
      label: '国内镜像',
      fetchImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://cdn.example.cn/apple.webp',
        extract: '苹果',
        providerId: 'ok_3',
        providerLabel: '国内镜像'
      })
    };

    const hit = await fetchWordImageWithFallback('apple', {
      timeoutMs: 1000,
      providers: [p1, p2, p3]
    });

    expect(p1.fetchImage).toHaveBeenCalledWith('apple', 1000);
    expect(p2.fetchImage).toHaveBeenCalledWith('apple', 1000);
    expect(p3.fetchImage).toHaveBeenCalledWith('apple', 1000);
    expect(hit?.imageUrl).toBe('https://cdn.example.cn/apple.webp');
    expect(hit?.providerId).toBe('ok_3');
  });

  it('returns null without throwing when all providers fail', async () => {
    const hit = await fetchWordImageWithFallback('obscureword', {
      timeoutMs: 500,
      providers: [
        { id: 'a', label: 'A', fetchImage: async () => null },
        {
          id: 'b',
          label: 'B',
          fetchImage: async () => {
            throw new Error('timeout');
          }
        }
      ]
    });
    expect(hit).toBeNull();
  });

  it('registers custom domestic provider in priority order and resets cleanly', () => {
    const custom: WordImageProvider = {
      id: 'cn_oss',
      label: 'OSS 图床',
      fetchImage: async () => null
    };
    const defaultCount = getWordImageProviders().length;
    registerWordImageProvider(custom, 'prepend');
    const afterPrepend = getWordImageProviders();
    expect(afterPrepend[0].id).toBe('cn_oss');
    expect(afterPrepend.length).toBe(defaultCount + 1);

    resetWordImageProviders();
    expect(getWordImageProviders().some((p) => p.id === 'cn_oss')).toBe(false);
  });

  it('rejects Wikipedia disambiguation payloads cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          type: 'disambiguation',
          thumbnail: { source: 'https://upload.wikimedia.org/disambig.jpg' }
        })
      })
    );

    const res = await fetchWikimediaSummary('spring', 1000);
    expect(res).toBeNull();
  });

  it('trips overseas circuit breaker after 2 consecutive failures and resets cleanly', async () => {
    const wikiFail: WordImageProvider = {
      id: 'wikipedia_en',
      label: 'Wikipedia',
      fetchImage: vi.fn().mockRejectedValue(new Error('timeout'))
    };
    const commonsFail: WordImageProvider = {
      id: 'wikimedia_commons',
      label: 'Commons',
      fetchImage: vi.fn().mockRejectedValue(new Error('timeout'))
    };

    expect(isRemoteImageCircuitOpen()).toBe(false);
    await fetchWordImageWithFallback('apple', { providers: [wikiFail, commonsFail], timeoutMs: 200 });
    expect(isRemoteImageCircuitOpen()).toBe(true);

    // Next call must skip overseas providers instantly without invoking fetchImage again
    await fetchWordImageWithFallback('orange', { providers: [wikiFail, commonsFail], timeoutMs: 200 });
    expect(wikiFail.fetchImage).toHaveBeenCalledTimes(1);
    expect(commonsFail.fetchImage).toHaveBeenCalledTimes(1);

    resetRemoteImageCircuit();
    expect(isRemoteImageCircuitOpen()).toBe(false);
  });
});
