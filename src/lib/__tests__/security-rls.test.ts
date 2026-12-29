import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
  isEncryptedPayload
} from '../cryptoBox';
import {
  DEFAULT_ROLEPLAY_API_CONFIG,
  deleteRoleplayApiConfigFromCloud,
  isRoleplayCloudSyncEnabled,
  pushRoleplayApiConfigToCloud,
  syncRoleplayApiConfigFromCloud
} from '../roleplayConfig';
import { deleteCloudUserDataAndAccount } from '../sync';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };
}

/** Minimal RLS-enforcing in-memory Supabase table simulator for cross-tenant tests. */
function createRlsMockSupabase(actingUserId: string | null) {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    user_word_progress: [],
    user_vocab_book: [],
    user_study_logs: [],
    user_roleplay_configs: []
  };

  function makeClient(uid: string | null): SupabaseClient {
    const client = {
      from(table: string) {
        const rows = tables[table];
        const filters: Array<{ col: string; val: unknown }> = [];
        return {
          select() {
            return {
              eq(col: string, val: unknown) {
                filters.push({ col, val });
                return {
                  async maybeSingle() {
                    if (!uid) return { data: null, error: { message: 'permission denied for anon' } };
                    const hit = rows.find(
                      (r) => r.user_id === uid && filters.every((f) => r[f.col] === f.val)
                    );
                    return { data: hit ?? null, error: null };
                  }
                };
              }
            };
          },
          async upsert(payload: Record<string, unknown>) {
            if (!uid) return { data: null, error: { message: 'permission denied for anon' } };
            if (payload.user_id !== uid) {
              return { data: null, error: { message: 'new row violates row-level security policy' } };
            }
            const idx = rows.findIndex((r) => r.user_id === payload.user_id);
            if (idx >= 0) rows[idx] = { ...payload };
            else rows.push({ ...payload });
            return { data: payload, error: null };
          },
          delete() {
            return {
              async eq(col: string, val: unknown) {
                if (!uid) return { data: null, error: { message: 'permission denied for anon' } };
                for (let i = rows.length - 1; i >= 0; i -= 1) {
                  // Enforce RLS USING (auth.uid() = user_id)
                  if (rows[i].user_id === uid && rows[i][col] === val) {
                    rows.splice(i, 1);
                  }
                }
                return { data: null, error: null };
              }
            };
          }
        };
      },
      async rpc(fnName: string) {
        if (fnName === 'delete_my_account') {
          if (!uid) return { data: null, error: { message: 'Not authenticated' } };
          for (const list of Object.values(tables)) {
            for (let i = list.length - 1; i >= 0; i -= 1) {
              if (list[i].user_id === uid) list.splice(i, 1);
            }
          }
          return { data: null, error: null };
        }
        return { data: null, error: { message: `Unknown RPC: ${fnName}` } };
      }
    };
    return client as unknown as SupabaseClient;
  }

  return { tables, client: makeClient(actingUserId), makeClient };
}

describe('Stage 4 security: AES-GCM encryption, RLS policy audit & cross-tenant isolation', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      localStorage: createMemoryStorage(),
      sessionStorage: createMemoryStorage()
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('audits supabase/schema.sql: all 6 tables enable RLS, revoke anon, and restrict RPCs strictly', () => {
    const schemaPath = path.resolve(__dirname, '../../../supabase/schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');

    const userTables = [
      'user_word_progress',
      'user_vocab_book',
      'user_study_logs',
      'user_roleplay_configs'
    ];
    for (const tbl of userTables) {
      expect(sql, `${tbl} must enable RLS`).toContain(`alter table public.${tbl} enable row level security`);
      expect(sql, `${tbl} must revoke anon`).toMatch(new RegExp(`revoke all on .*public\\.${tbl}.* from .*anon`, 's'));
      for (const action of ['select', 'insert', 'update', 'delete']) {
        expect(sql, `${tbl} missing ${action} RLS policy`).toMatch(
          new RegExp(`on public\\.${tbl}\\s+for ${action} to authenticated`, 'i')
        );
      }
    }

    // Internal quota, budget alert & redemption code tables must block anon AND authenticated completely
    for (const tbl of [
      'voice_quota_daily',
      'voice_budget_alerts',
      'redemption_codes',
      'roleplay_chat_quota_daily',
      'roleplay_usage_alerts'
    ]) {
      expect(sql).toContain(`alter table public.${tbl} enable row level security`);
      expect(sql).toContain(`revoke all on public.${tbl} from public, anon, authenticated`);
    }

    // Membership & redemption history tables must be strictly read-only for authenticated users (no client INSERT/UPDATE/DELETE)
    for (const tbl of ['user_subscriptions', 'redemption_history']) {
      expect(sql).toContain(`alter table public.${tbl} enable row level security`);
      expect(sql).toContain(`revoke all on public.${tbl} from public, anon, authenticated`);
      expect(sql).toContain(`grant select on public.${tbl} to authenticated`);
      expect(sql).not.toMatch(new RegExp(`on public\\.${tbl}\\s+for (insert|update|delete) to authenticated`, 'i'));
    }

    // RPC privileges
    expect(sql).toContain('revoke all on function public.delete_my_account() from public, anon');
    expect(sql).toContain('revoke all on function public.get_my_membership_status() from public, anon');
    expect(sql).toContain('revoke all on function public.redeem_membership_code(text) from public, anon');
    expect(sql).toContain(
      'revoke all on function public.consume_voice_session_quota(uuid, integer, integer, integer, integer) from public, anon, authenticated'
    );
    expect(sql).toContain(
      'revoke all on function public.consume_roleplay_chat_quota(uuid, text, integer, integer, integer, integer) from public, anon, authenticated'
    );
    expect(sql).toContain(
      'revoke all on function public.check_user_is_pro(uuid) from public, anon, authenticated'
    );
    expect(sql).toContain('pg_advisory_xact_lock');
  });

  it('encrypts API configs with AES-256-GCM and rejects weak/wrong passphrases or tampering', async () => {
    const secretConfig = { ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'sk-super-secret-123456' };

    await expect(encryptJsonWithPassphrase(secretConfig, '123')).rejects.toThrow(/6 位/);
    const envelope = await encryptJsonWithPassphrase(secretConfig, 'strong-pass-99');
    expect(isEncryptedPayload(envelope)).toBe(true);
    expect(JSON.stringify(envelope)).not.toContain('sk-super-secret-123456');

    const restored = await decryptJsonWithPassphrase<typeof secretConfig>(envelope, 'strong-pass-99');
    expect(restored.apiKey).toBe('sk-super-secret-123456');

    await expect(decryptJsonWithPassphrase(envelope, 'wrong-pass-00')).rejects.toThrow(/解密/);

    const tampered = { ...envelope, ciphertext: `${envelope.ciphertext.slice(0, -2)}AA` };
    await expect(decryptJsonWithPassphrase(tampered, 'strong-pass-99')).rejects.toThrow(/解密/);
  });

  it('enforces opt-in encrypted cloud sync and cross-tenant isolation across user A, user B, and anon', async () => {
    expect(isRoleplayCloudSyncEnabled()).toBe(false);

    const mock = createRlsMockSupabase('user-a');
    const clientA = mock.makeClient('user-a');
    const clientB = mock.makeClient('user-b');
    const clientAnon = mock.makeClient(null);

    const cfgA = { ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'sk-tenant-a-key-9999' };

    // Refuse plaintext upload when passphrase is missing/too short
    const rejected = await pushRoleplayApiConfigToCloud(clientA, 'user-a', cfgA, '');
    expect(rejected.ok).toBe(false);
    expect(mock.tables.user_roleplay_configs).toHaveLength(0);

    // Upload encrypted envelope as User A
    const uploaded = await pushRoleplayApiConfigToCloud(clientA, 'user-a', cfgA, 'pass-alpha-1');
    expect(uploaded.ok).toBe(true);
    expect(isEncryptedPayload(mock.tables.user_roleplay_configs[0].config)).toBe(true);
    expect(JSON.stringify(mock.tables.user_roleplay_configs[0])).not.toContain('sk-tenant-a-key-9999');

    // User B cannot read User A's config
    const readByB = await syncRoleplayApiConfigFromCloud(clientB, 'user-b', 'pass-alpha-1');
    expect(readByB.status).toBe('none');

    // Anon cannot read User A's config
    const readByAnon = await syncRoleplayApiConfigFromCloud(clientAnon, 'user-a', 'pass-alpha-1');
    expect(readByAnon.status).toBe('error');

    // User B deleting cloud config cannot touch User A's row
    await deleteRoleplayApiConfigFromCloud(clientB, 'user-b');
    expect(mock.tables.user_roleplay_configs).toHaveLength(1);

    // User A can decrypt with passphrase; omitting passphrase yields needs_passphrase (never overwrites!)
    const noPass = await syncRoleplayApiConfigFromCloud(clientA, 'user-a');
    expect(noPass.status).toBe('needs_passphrase');

    const withPass = await syncRoleplayApiConfigFromCloud(clientA, 'user-a', 'pass-alpha-1');
    expect(withPass.status).toBe('decrypted');
    expect(withPass.config?.apiKey).toBe('sk-tenant-a-key-9999');

    // Seed cross-tenant progress row for User B, then delete User A account -> User B survives intact
    mock.tables.user_word_progress.push(
      { user_id: 'user-a', word_id: 'abandon' },
      { user_id: 'user-b', word_id: 'ability' }
    );
    const delA = await deleteCloudUserDataAndAccount(clientA, 'user-a');
    expect(delA.cloudTablesCleared).toBe(true);
    expect(delA.authAccountDeleted).toBe(true);
    expect(mock.tables.user_word_progress).toEqual([{ user_id: 'user-b', word_id: 'ability' }]);
    expect(mock.tables.user_roleplay_configs).toHaveLength(0);
  });
});
