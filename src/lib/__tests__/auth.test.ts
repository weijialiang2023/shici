import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_PUBLIC_REDIRECT_URL, formatAuthError, getAuthRedirectUrl, submitEmailAuth } from '../auth';

function createMockClient(impl: {
  signInWithPassword?: (args: { email: string; password: string }) => Promise<unknown>;
  signUp?: (args: { email: string; password: string; options?: { emailRedirectTo?: string } }) => Promise<unknown>;
}): SupabaseClient {
  return {
    auth: {
      signInWithPassword: impl.signInWithPassword ?? vi.fn(),
      signUp: impl.signUp ?? vi.fn(),
      resend: vi.fn()
    }
  } as unknown as SupabaseClient;
}

describe('Auth helpers (auto-create on login + redirect isolation)', () => {
  it('routes localhost and tauri redirects to public HTTPS Pages URL', () => {
    expect(
      getAuthRedirectUrl({ protocol: 'http:', hostname: 'localhost', origin: 'http://localhost:5173' }, '/')
    ).toBe(DEFAULT_PUBLIC_REDIRECT_URL);

    expect(
      getAuthRedirectUrl({ protocol: 'tauri:', hostname: 'localhost', origin: 'tauri://localhost' }, '/')
    ).toBe(DEFAULT_PUBLIC_REDIRECT_URL);

    expect(
      getAuthRedirectUrl({ protocol: 'http:', hostname: 'tauri.localhost', origin: 'http://tauri.localhost' }, '/')
    ).toBe(DEFAULT_PUBLIC_REDIRECT_URL);

    expect(DEFAULT_PUBLIC_REDIRECT_URL).toBe('https://shici-7ma.pages.dev/');

    expect(
      getAuthRedirectUrl(
        { protocol: 'https:', hostname: 'shici-7ma.pages.dev', origin: 'https://shici-7ma.pages.dev' },
        '/'
      )
    ).toBe('https://shici-7ma.pages.dev/');

    expect(
      getAuthRedirectUrl(
        { protocol: 'https:', hostname: 'weijialiang2023.github.io', origin: 'https://weijialiang2023.github.io' },
        '/shici/'
      )
    ).toBe('https://weijialiang2023.github.io/shici/');
  });

  it('signs in existing user directly without calling signUp', async () => {
    const signUp = vi.fn();
    const client = createMockClient({
      signInWithPassword: async () => ({
        data: { user: { email: 'stu@example.com' }, session: { access_token: 'tok' } },
        error: null
      }),
      signUp
    });

    const res = await submitEmailAuth(client, {
      email: 'Stu@Example.com ',
      password: 'password123',
      mode: 'signin',
      autoRegister: true
    });

    expect(res).toEqual({ status: 'signed_in', email: 'stu@example.com' });
    expect(signUp).not.toHaveBeenCalled();
  });

  it('auto-creates account and logs in when unregistered and autoconfirm is enabled', async () => {
    const signUp = vi.fn(async () => ({
      data: {
        user: { email: 'newuser@example.com', identities: [{ id: '1' }] },
        session: { access_token: 'new-tok' }
      },
      error: null
    }));

    const client = createMockClient({
      signInWithPassword: async () => ({
        data: { user: null, session: null },
        error: { message: 'Invalid login credentials' }
      }),
      signUp
    });

    const res = await submitEmailAuth(client, {
      email: 'newuser@example.com',
      password: 'password123',
      mode: 'signin',
      autoRegister: true,
      redirectTo: 'https://weijialiang2023.github.io/shici/'
    });

    expect(res).toEqual({ status: 'signed_up_and_in', email: 'newuser@example.com' });
    expect(signUp).toHaveBeenCalledWith({
      email: 'newuser@example.com',
      password: 'password123',
      options: { emailRedirectTo: 'https://weijialiang2023.github.io/shici/' }
    });
  });

  it('reports wrong password when email already exists (empty identities) during auto-create', async () => {
    const client = createMockClient({
      signInWithPassword: async () => ({
        data: { user: null, session: null },
        error: { message: 'Invalid login credentials' }
      }),
      signUp: async () => ({
        data: {
          user: { email: 'existing@example.com', identities: [] },
          session: null
        },
        error: null
      })
    });

    const res = await submitEmailAuth(client, {
      email: 'existing@example.com',
      password: 'wrong-password',
      mode: 'signin',
      autoRegister: true
    });

    expect(res.status).toBe('error');
    if (res.status === 'error') {
      expect(res.message).toContain('密码不正确');
    }
  });

  it('skips auto-create when autoRegister is unchecked and translates errors cleanly', async () => {
    const signUp = vi.fn();
    const client = createMockClient({
      signInWithPassword: async () => ({
        data: { user: null, session: null },
        error: { message: 'Invalid login credentials' }
      }),
      signUp
    });

    const res = await submitEmailAuth(client, {
      email: 'user@example.com',
      password: 'password123',
      mode: 'signin',
      autoRegister: false
    });

    expect(signUp).not.toHaveBeenCalled();
    expect(res).toEqual({ status: 'error', message: formatAuthError('Invalid login credentials') });
  });
});
