import { Keyboard, Loader2, Mic, Phone, PhoneOff, Send, Volume2 } from 'lucide-react';
import { getVoicePhaseCopy, type VoiceCallPhase } from './roleplayRoomHelpers';

interface RoleplayVoiceConsoleProps {
  inputMode: 'voice' | 'text';
  callActive: boolean;
  callPhase: VoiceCallPhase;
  aiRoleZh: string;
  bailianRealtimeReady: boolean;
  directAudioSupported: boolean;
  realtimeConnected: boolean;
  quietNotice: string | null;
  micLevel: number;
  draftInput: string;
  thinking: boolean;
  onStartVoiceCall: () => void;
  onSwitchToText: () => void;
  onSwitchToVoice: () => void;
  onBargeIn: () => void;
  onCommitTurn: () => void;
  onEndVoiceCall: () => void;
  onDraftChange: (value: string) => void;
  onSendText: (text: string) => void;
}

export function RoleplayVoiceConsole({
  inputMode,
  callActive,
  callPhase,
  aiRoleZh,
  bailianRealtimeReady,
  directAudioSupported,
  realtimeConnected,
  quietNotice,
  micLevel,
  draftInput,
  thinking,
  onStartVoiceCall,
  onSwitchToText,
  onSwitchToVoice,
  onBargeIn,
  onCommitTurn,
  onEndVoiceCall,
  onDraftChange,
  onSendText
}: RoleplayVoiceConsoleProps) {
  if (inputMode === 'text') {
    return (
      <div className="space-y-2 pt-1">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSendText(draftInput);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={draftInput}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder="用英文打字应对当前状况…"
            className="min-h-[44px] flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-sm"
          />

          <button
            type="submit"
            disabled={!draftInput.trim() || thinking}
            aria-label="发送"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--cta-bg)] text-[var(--cta-ink)] disabled:opacity-40"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onSwitchToVoice}
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
          >
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            切回真人语音通话
          </button>
        </div>
      </div>
    );
  }

  const phaseCopy = getVoicePhaseCopy({
    callPhase,
    aiRoleZh,
    realtimeConnected,
    quietNotice
  });

  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
      {!callActive ? (
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={callPhase === 'connecting'}
            onClick={onStartVoiceCall}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-5 py-3 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985] disabled:opacity-60"
          >
            {callPhase === 'connecting' ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                正在接通语音通话…
              </>
            ) : (
              <>
                <Phone className="h-4 w-4" aria-hidden="true" />
                {bailianRealtimeReady
                  ? '开始国内低延迟实时通话（支持随时插话）'
                  : '开始真人语音通话（自动接麦）'}
              </>
            )}
          </button>
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
            <span>
              {bailianRealtimeReady
                ? 'WebRTC 端到端直连阿里云北京节点 · 真人声线 + 硬件消回声 + 随时打断'
                : directAudioSupported
                  ? '对方说完自动开麦 · 开场白已预加载，支持原声识别与自然停顿提交'
                  : '当前配置为打字模式；如需真人语音通话请在右上角 API 切换阿里云百炼或 Gemini'}
            </span>
            <button
              type="button"
              onClick={onSwitchToText}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--accent)] hover:underline"
            >
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              改用打字
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
                  callPhase === 'user_speaking'
                    ? 'bg-[var(--ok)] text-white'
                    : callPhase === 'waiting_speech'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : callPhase === 'ai_speaking'
                        ? 'bg-[var(--amber)]/20 text-[var(--amber)]'
                        : 'bg-[var(--raised)] text-[var(--ink-soft)]'
                }`}
              >
                {(callPhase === 'waiting_speech' || callPhase === 'user_speaking') && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full border-2 border-current opacity-35 transition-transform duration-75"
                    style={{ transform: `scale(${1 + micLevel * 0.45})` }}
                  />
                )}
                {callPhase === 'ai_thinking' ||
                callPhase === 'connecting' ||
                callPhase === 'ai_synthesizing' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : callPhase === 'ai_speaking' ? (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Mic className="h-4 w-4" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--ink)]">{phaseCopy.title}</div>
                <div className="text-xs text-[var(--muted)]">{phaseCopy.subtitle}</div>
              </div>
            </div>
          </div>

          {(callPhase === 'waiting_speech' || callPhase === 'user_speaking') && (
            <div className="flex h-5 items-center justify-center gap-1" aria-hidden="true">
              {[0.35, 0.65, 0.9, 1, 0.85, 0.6, 0.4].map((weight, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full transition-all duration-75 ${
                    callPhase === 'user_speaking' ? 'bg-[var(--ok)]' : 'bg-[var(--accent)]/60'
                  }`}
                  style={{
                    height: `${Math.max(4, Math.min(20, Math.round(4 + micLevel * weight * 20)))}px`
                  }}
                />
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(callPhase === 'ai_speaking' || callPhase === 'ai_synthesizing') && (
                <button
                  type="button"
                  onClick={onBargeIn}
                  className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent)]"
                >
                  <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  打断说话
                </button>
              )}
              {callPhase === 'user_speaking' && (
                <button
                  type="button"
                  onClick={onCommitTurn}
                  className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl bg-[var(--ok)] px-3 py-1.5 text-xs font-medium text-white transition-colors"
                >
                  <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  立即发送
                </button>
              )}
              <button
                type="button"
                onClick={onSwitchToText}
                className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                <Keyboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                打字
              </button>
            </div>

            <button
              type="button"
              onClick={onEndVoiceCall}
              className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--warn)]/40 bg-[var(--warn)]/10 px-3 py-1.5 text-xs font-medium text-[var(--warn)] hover:bg-[var(--warn)]/20"
            >
              <PhoneOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              暂停通话
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
