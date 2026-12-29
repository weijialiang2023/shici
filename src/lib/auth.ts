import type { SupabaseClient } from '@supabase/supabase-js';
import { SITE_ORIGIN } from './siteConfig';

export const DEFAULT_PUBLIC_REDIRECT_URL = `${SITE_ORIGIN}/`;

interface LocationLike {
  protocol: string;
  hostname: string;
  origin: string;
}

/**
 * Resolve a universally reachable redirect URL for verification emails.
 * Prevents emails sent from local dev (`localhost` / `127.0.0.1`) or Tauri desktop (`tauri://` / `tauri.localhost`)
 * from pointing to unreachable `localhost:3000` on phones or external networks.
 */
export function getAuthRedirectUrl(
  locationLike: LocationLike | undefined = typeof window !== 'undefined' ? window.location : undefined,
  baseUrl: string = import.meta.env.BASE_URL || '/shici/'
): string {
  const configured = (import.meta.env.VITE_AUTH_REDIRECT_URL || '').trim();
  if (configured) return configured;

  if (locationLike) {
    const host = locationLike.hostname.toLowerCase();
    const isLocalOrDesktop =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'tauri.localhost' ||
      host.endsWith('.localhost') ||
      locationLike.protocol === 'tauri:' ||
      locationLike.protocol === 'file:';

    if (!isLocalOrDesktop && locationLike.protocol === 'https:' && locationLike.origin.startsWith('https://')) {
      const normalizedBase = baseUrl.startsWith('/') ? baseUrl : `/${baseUrl.replace(/^\.?\//, '')}`;
      const withTrailingSlash = normalizedBase.endsWith('/') ? normalizedBase : `${normalizedBase}/`;
      return `${locationLike.origin}${withTrailingSlash}`;
    }
  }

  return DEFAULT_PUBLIC_REDIRECT_URL;
}

export function formatAuthError(message: string): string {
  const raw = (message || '').trim();
  const lower = raw.toLowerCase();

  if (lower.includes('email not confirmed')) {
    return '该账号尚未完成邮箱验证。请前往邮箱点击验证链接，或在 Supabase 后台关闭 Confirm email 开启免验证直登。';
  }
  if (lower.includes('invalid login credentials')) {
    return '邮箱或密码错误，请检查后重试。';
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return '邮箱或密码不正确，请检查后重试。';
  }
  if (lower.includes('at least 6 characters') || lower.includes('at least 8 characters') || lower.includes('password should be')) {
    return '密码长度不足，新注册账号请至少设置 8 位密码。';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('seconds')) {
    return '操作或发送邮件过于频繁，请稍等片刻后再试。';
  }
  if (lower.includes('otp_expired') || lower.includes('invalid or has expired')) {
    return '邮箱验证链接已失效或过期，请重新发送验证邮件，或在后台关闭邮箱验证。';
  }
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('load failed')) {
    return '无法连接云同步服务，请检查当前网络（本地学习进度仍安全保存）。';
  }
  return raw || '操作失败，请检查邮箱与密码后重试。';
}

export type EmailAuthOutcome =
  | { status: 'signed_in' | 'signed_up_and_in'; email: string }
  | { status: 'needs_email_confirm'; email: string; message: string }
  | { status: 'error'; message: string; showResend?: boolean };

export interface SubmitEmailAuthParams {
  email: string;
  password: string;
  mode: 'signin' | 'signup';
  autoRegister: boolean;
  redirectTo?: string;
}

export async function submitEmailAuth(
  client: SupabaseClient,
  params: SubmitEmailAuthParams
): Promise<EmailAuthOutcome> {
  const cleanEmail = params.email.trim().toLowerCase();
  const emailRedirectTo = params.redirectTo || getAuthRedirectUrl();

  const handleSignUp = async (fromAutoCreate: boolean): Promise<EmailAuthOutcome> => {
    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password: params.password,
      options: { emailRedirectTo }
    });

    if (error) {
      return { status: 'error', message: formatAuthError(error.message) };
    }

    // Supabase obfuscates existing confirmed emails on signUp by returning a user with empty identities[]
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        status: 'error',
        message: '邮箱或密码不正确，请检查后重试。'
      };
    }

    if (data.session) {
      return {
        status: 'signed_up_and_in',
        email: data.user?.email || cleanEmail
      };
    }

    return {
      status: 'needs_email_confirm',
      email: data.user?.email || cleanEmail,
      message: fromAutoCreate
        ? '已为你自动创建账号，但当前云端仍开启了邮箱验证。请前往邮箱点击验证链接（或联系管理员关闭 Confirm email 后即可免验证直登）。'
        : '注册成功，请前往邮箱点击验证链接后再登录；本地游客进度会在登录时自动合并。'
    };
  };

  if (params.mode === 'signup') {
    return handleSignUp(false);
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password: params.password
  });

  if (!error) {
    return {
      status: 'signed_in',
      email: data.user?.email || cleanEmail
    };
  }

  const lowerErr = error.message.toLowerCase();
  if (lowerErr.includes('email not confirmed')) {
    return {
      status: 'error',
      message: formatAuthError(error.message),
      showResend: true
    };
  }

  if (params.autoRegister && lowerErr.includes('invalid login credentials')) {
    return handleSignUp(true);
  }

  return {
    status: 'error',
    message: formatAuthError(error.message)
  };
}

export async function resendConfirmationEmail(
  client: SupabaseClient,
  email: string,
  redirectTo?: string
): Promise<{ ok: boolean; message: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, message: '请先输入邮箱地址。' };
  }
  const emailRedirectTo = redirectTo || getAuthRedirectUrl();
  const { error } = await client.auth.resend({
    type: 'signup',
    email: cleanEmail,
    options: { emailRedirectTo }
  });
  if (error) {
    return { ok: false, message: formatAuthError(error.message) };
  }
  return {
    ok: true,
    message: '已重新发送验证邮件，请查收最新一封邮件并直接点击其中链接完成验证。'
  };
}
