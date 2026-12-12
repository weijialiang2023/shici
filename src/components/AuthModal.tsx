import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (email: string) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setError('当前未配置云同步服务，请先设置 Supabase 环境变量。');
      return;
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const trimmedEmail = email.trim();
      if (mode === 'signin') {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password
        });
        if (signInErr) throw signInErr;
        onSuccess(data.user?.email || trimmedEmail);
        onClose();
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: trimmedEmail,
          password
        });
        if (signUpErr) throw signUpErr;
        if (data.session) {
          onSuccess(data.user?.email || trimmedEmail);
          onClose();
        } else {
          setNotice('注册成功，请前往邮箱完成验证后再登录。本地游客进度会在登录时自动合并。');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请检查邮箱与密码');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6">
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-title" className="text-lg font-semibold text-[var(--ink)]">
            {mode === 'signin' ? '登录拾词云同步' : '注册拾词账号'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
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
              className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[var(--muted)]">
              密码（至少 6 位）
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="输入密码"
              className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-[var(--warn)]/30 bg-[var(--warn)]/10 px-3 py-2 text-xs text-[var(--warn)]">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-lg border border-[var(--ok)]/30 bg-[var(--ok)]/10 px-3 py-2 text-xs text-[var(--ok)]">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {loading ? '处理中…' : (mode === 'signin' ? '登录并合并进度' : '创建账号')}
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
            }}
            className="font-medium text-[var(--accent)] hover:underline"
          >
            {mode === 'signin' ? '立即注册' : '返回登录'}
          </button>
        </div>
      </div>
    </div>
  );
}
