import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import { resendConfirmationEmail, submitEmailAuth } from '../lib/auth';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (email: string) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [autoRegister, setAutoRegister] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [canResend, setCanResend] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCanResend(false);
    setLoading(true);
    try {
      const client = await getSupabase();
      if (!client) {
        setError('当前未配置云同步服务，请先设置 Supabase 环境变量。');
        return;
      }
      const outcome = await submitEmailAuth(client, {
        email,
        password,
        mode,
        autoRegister
      });
      if (outcome.status === 'signed_in' || outcome.status === 'signed_up_and_in') {
        onSuccess(outcome.email);
        onClose();
      } else if (outcome.status === 'needs_email_confirm') {
        setNotice(outcome.message);
        setCanResend(true);
      } else if (outcome.status === 'error') {
        setError(outcome.message);
        setCanResend(Boolean(outcome.showResend));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请检查邮箱与密码');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (resending) return;
    setResending(true);
    setError(null);
    try {
      const client = await getSupabase();
      if (!client) return;
      const res = await resendConfirmationEmail(client, email);
      if (res.ok) {
        setNotice(res.message);
      } else {
        setError(res.message);
      }
    } finally {
      setResending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-title" className="text-lg font-semibold text-[var(--ink)]">
            {mode === 'signin' ? '登录拾词云同步' : '注册拾词账号'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-sm text-[var(--ink-soft)]">
          登录后，当前设备的游客学习进度会自动无损合并至云端账号。
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[var(--muted)]">
              邮箱
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--muted)] sm:text-sm"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[var(--muted)]">
              {mode === 'signup' || autoRegister ? '密码（新注册建议至少 8 位）' : '密码'}
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'signup' ? 8 : 6}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? '设置至少 8 位密码' : '输入密码'}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--muted)] sm:text-sm"
            />
          </div>

          {mode === 'signin' && (
            <label
              htmlFor="auth-auto-register"
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--raised)]/60 px-3 py-2.5"
            >
              <input
                id="auth-auto-register"
                type="checkbox"
                checked={autoRegister}
                onChange={(e) => setAutoRegister(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
              />
              <span className="text-xs leading-relaxed text-[var(--ink)]">
                <span className="font-medium">若没有注册则自动创建</span>
                <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
                  首次输入邮箱与密码即可一步完成注册并登录，无需切换界面
                </span>
              </span>
            </label>
          )}

          {error && (
            <p className="rounded-lg border border-[var(--warn)]/30 bg-[var(--warn)]/10 px-3 py-2 text-xs leading-relaxed text-[var(--warn)]">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-lg border border-[var(--ok)]/30 bg-[var(--ok)]/10 px-3 py-2 text-xs leading-relaxed text-[var(--ok)]">
              {notice}
            </p>
          )}

          {canResend && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={resending}
                onClick={() => void handleResend()}
                className="text-xs font-medium text-[var(--accent)] hover:underline disabled:opacity-50"
              >
                {resending ? '正在重发…' : '重新发送验证邮件'}
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {loading
              ? '处理中…'
              : mode === 'signin'
                ? autoRegister
                  ? '登录 / 自动创建并同步'
                  : '登录并合并进度'
                : '创建账号'}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-4 text-xs text-[var(--ink-soft)]">
          <span>{mode === 'signin' ? '还没有账号？' : '已有账号？'}</span>
          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
              setError(null);
              setNotice(null);
              setCanResend(false);
            }}
            className="font-medium text-[var(--accent)] hover:underline"
          >
            {mode === 'signin' ? '单独注册' : '返回登录'}
          </button>
        </div>
      </div>
    </div>
  );
}
