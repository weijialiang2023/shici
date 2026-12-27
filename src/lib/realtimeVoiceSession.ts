import type { RoleplayApiConfig, RoleplayScenario, RoleplayTrainingSettings } from '../types/roleplay';
import { DEFAULT_BAILIAN_REALTIME_MODEL, resolveRtcProxyUrl } from './roleplayConfig';
import { buildRealtimeVoiceInstructions } from './roleplayAi';
import { pickBailianScenarioVoice } from './voiceEngine';

export type RealtimeCallPhase =
  | 'connecting'
  | 'ai_speaking'
  | 'waiting_speech'
  | 'user_speaking'
  | 'ai_thinking';

export type ParsedRealtimeEvent =
  | { kind: 'session_ready' }
  | { kind: 'user_speech_started' }
  | { kind: 'user_speech_stopped' }
  | { kind: 'user_transcript'; text: string }
  | { kind: 'assistant_audio_started' }
  | { kind: 'assistant_transcript_delta'; responseId: string; delta: string }
  | { kind: 'assistant_transcript_done'; responseId: string; text: string }
  | { kind: 'response_done'; responseId: string }
  | { kind: 'error'; message: string }
  | { kind: 'ignore' };

/**
 * Parse OpenAI / Qwen-Omni Realtime DataChannel JSON events into normalized UI transitions.
 */
export function parseRealtimeServerEvent(raw: string): ParsedRealtimeEvent {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { kind: 'ignore' };
  }

  const type = typeof msg.type === 'string' ? msg.type : '';
  const responseId =
    typeof msg.response_id === 'string'
      ? msg.response_id
      : typeof (msg.response as Record<string, unknown> | undefined)?.id === 'string'
        ? String((msg.response as Record<string, unknown>).id)
        : 'current';

  switch (type) {
    case 'session.created':
    case 'session.updated':
      return { kind: 'session_ready' };

    case 'input_audio_buffer.speech_started':
      return { kind: 'user_speech_started' };

    case 'input_audio_buffer.speech_stopped':
    case 'input_audio_buffer.committed':
      return { kind: 'user_speech_stopped' };

    case 'conversation.item.input_audio_transcription.completed': {
      const text = typeof msg.transcript === 'string' ? msg.transcript.trim() : '';
      return text ? { kind: 'user_transcript', text } : { kind: 'ignore' };
    }

    case 'output_audio_buffer.started':
    case 'response.audio.delta':
    case 'response.output_audio.delta':
      return { kind: 'assistant_audio_started' };

    case 'response.audio_transcript.delta':
    case 'response.output_audio_transcript.delta':
    case 'response.text.delta': {
      const delta = typeof msg.delta === 'string' ? msg.delta : '';
      return delta ? { kind: 'assistant_transcript_delta', responseId, delta } : { kind: 'ignore' };
    }

    case 'response.audio_transcript.done':
    case 'response.output_audio_transcript.done':
    case 'response.text.done': {
      const text =
        typeof msg.transcript === 'string'
          ? msg.transcript.trim()
          : typeof msg.text === 'string'
            ? msg.text.trim()
            : '';
      return { kind: 'assistant_transcript_done', responseId, text };
    }

    case 'response.done':
    case 'output_audio_buffer.stopped':
      return { kind: 'response_done', responseId };

    case 'error': {
      const errObj = msg.error as Record<string, unknown> | undefined;
      const errMsg =
        (typeof errObj?.message === 'string' && errObj.message.trim()) ||
        (typeof msg.message === 'string' && msg.message.trim()) ||
        '实时语音会话出现异常';
      return { kind: 'error', message: errMsg };
    }

    default:
      return { kind: 'ignore' };
  }
}

export interface RealtimeVoiceSession {
  interrupt: () => void;
  commitTurn: () => void;
  sendUserText: (text: string) => void;
  updateInstructions: (instructions: string) => void;
  destroy: () => void;
}

export interface CreateBailianWebRtcOptions {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  training: RoleplayTrainingSettings;
  challengeWords: string[];
  supabaseAccessToken?: string | null;
  onPhaseChange: (phase: RealtimeCallPhase) => void;
  onLevel: (level: number) => void;
  onUserTranscript: (text: string) => void;
  onAssistantDelta: (responseId: string, delta: string) => void;
  onAssistantDone: (responseId: string, fullText: string) => void;
  onError: (message: string) => void;
  onDisconnected?: () => void;
}

export function isWebRtcRealtimeSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return Boolean(
    typeof window.RTCPeerConnection === 'function' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

async function waitForIceGathering(pc: RTCPeerConnection, maxWaitMs = 1200): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      pc.removeEventListener('icegatheringstatechange', onState);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    pc.addEventListener('icegatheringstatechange', onState);
    window.setTimeout(finish, maxWaitMs);
  });
}

/**
 * Establishes a zero-SDK browser WebRTC + DataChannel session to Aliyun Bailian Qwen-Omni-Realtime
 * via the stateless Supabase Edge Function SDP exchange relay.
 */
export async function createBailianWebRtcSession(
  opts: CreateBailianWebRtcOptions
): Promise<RealtimeVoiceSession | null> {
  if (!isWebRtcRealtimeSupported()) {
    opts.onError('当前浏览器不支持 WebRTC 实时语音，请升级浏览器或改用打字模式。');
    return null;
  }

  const proxyUrl = resolveRtcProxyUrl(opts.config);
  if (!proxyUrl) {
    opts.onError(
      '尚未配置国内实时语音 SDP 中转地址（需部署 Supabase Edge Function `roleplay-rtc-session` 或在高级设置填写中转 URL）。'
    );
    return null;
  }

  let localStream: MediaStream;
  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
  } catch (err) {
    const name = (err as Error)?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      opts.onError('未获得麦克风权限，请在浏览器地址栏允许麦克风访问后再开启实时通话。');
    } else if (name === 'NotFoundError') {
      opts.onError('未检测到可用麦克风设备。');
    } else {
      opts.onError('无法启动麦克风，请检查系统权限设置。');
    }
    return null;
  }

  const pc = new RTCPeerConnection();
  const remoteAudio = new Audio();
  remoteAudio.autoplay = true;
  (remoteAudio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;

  let destroyed = false;
  let meterTimer: number | null = null;
  let openingFallbackTimer: number | null = null;
  let meterCtx: AudioContext | null = null;

  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    if (meterTimer !== null) {
      window.clearInterval(meterTimer);
      meterTimer = null;
    }
    if (openingFallbackTimer !== null) {
      window.clearTimeout(openingFallbackTimer);
      openingFallbackTimer = null;
    }
    opts.onLevel(0);
    try {
      dc.close();
    } catch {
      // ignore
    }
    try {
      pc.close();
    } catch {
      // ignore
    }
    for (const track of localStream.getTracks()) {
      try {
        track.stop();
      } catch {
        // ignore
      }
    }
    try {
      remoteAudio.pause();
      remoteAudio.srcObject = null;
    } catch {
      // ignore
    }
    if (meterCtx) {
      void meterCtx.close().catch(() => {});
      meterCtx = null;
    }
  };

  // Live microphone level meter for visual waveform feedback
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      meterCtx = new AudioCtx();
      const src = meterCtx.createMediaStreamSource(localStream);
      const analyser = meterCtx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      meterTimer = window.setInterval(() => {
        if (destroyed) return;
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        opts.onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 6.5));
      }, 60);
    }
  } catch {
    // Non-fatal: continue call even if AudioContext meter fails
  }

  for (const track of localStream.getAudioTracks()) {
    pc.addTrack(track, localStream);
  }

  pc.ontrack = (event) => {
    if (destroyed) return;
    if (event.track.kind === 'audio' && event.streams[0]) {
      remoteAudio.srcObject = event.streams[0];
      void remoteAudio.play().catch(() => {});
    }
  };

  const dc = pc.createDataChannel('oai-events');
  const accumulatedTranscripts = new Map<string, string>();
  let openingTriggered = false;

  const sendEvent = (payload: Record<string, unknown>) => {
    if (destroyed || dc.readyState !== 'open') return;
    try {
      dc.send(JSON.stringify(payload));
    } catch {
      // ignore
    }
  };

  const triggerOpeningOnce = () => {
    if (destroyed || openingTriggered) return;
    openingTriggered = true;
    if (openingFallbackTimer !== null) {
      window.clearTimeout(openingFallbackTimer);
      openingFallbackTimer = null;
    }
    opts.onPhaseChange('ai_speaking');
    sendEvent({
      type: 'response.create',
      response: {
        modalities: ['text', 'audio'],
        instructions: `Say ONLY this exact opening line verbatim right now with zero preamble or extra words: ${opts.scenario.openingLine}`
      }
    });
  };

  dc.onopen = () => {
    if (destroyed) return;
    const voice = pickBailianScenarioVoice(opts.scenario.id, opts.config.realtimeVoice);
    const rtModel = (opts.config.realtimeModel || DEFAULT_BAILIAN_REALTIME_MODEL).trim();
    const instructions = buildRealtimeVoiceInstructions(opts.scenario, {
      difficulty: opts.training.difficulty,
      enableTwist: opts.training.enableTwist,
      twistActive: false,
      challengeWords: opts.challengeWords,
      speechRate: opts.training.speechRate
    });

    sendEvent({
      type: 'session.update',
      session: {
        modalities: ['text', 'audio'],
        voice,
        instructions,
        input_audio_transcription: {
          model: /qwen3/i.test(rtModel) ? 'qwen3-asr-flash-realtime' : 'gummy-realtime-v1'
        },
        turn_detection: {
          type: 'server_vad',
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 800
        }
      }
    });

    // Wait briefly for `session.updated` so instructions take effect before speaking (fallback at 300ms)
    openingFallbackTimer = window.setTimeout(triggerOpeningOnce, 300);
  };

  dc.onmessage = (ev) => {
    if (destroyed || typeof ev.data !== 'string') return;
    const parsed = parseRealtimeServerEvent(ev.data);
    switch (parsed.kind) {
      case 'session_ready':
        triggerOpeningOnce();
        break;
      case 'user_speech_started':
        opts.onPhaseChange('user_speaking');
        break;
      case 'user_speech_stopped':
        opts.onPhaseChange('ai_thinking');
        break;
      case 'user_transcript':
        opts.onUserTranscript(parsed.text);
        break;
      case 'assistant_audio_started':
        opts.onPhaseChange('ai_speaking');
        break;
      case 'assistant_transcript_delta': {
        const next = (accumulatedTranscripts.get(parsed.responseId) || '') + parsed.delta;
        accumulatedTranscripts.set(parsed.responseId, next);
        opts.onPhaseChange('ai_speaking');
        opts.onAssistantDelta(parsed.responseId, parsed.delta);
        break;
      }
      case 'assistant_transcript_done': {
        const finalText = parsed.text || (accumulatedTranscripts.get(parsed.responseId) || '').trim();
        accumulatedTranscripts.delete(parsed.responseId);
        if (finalText) opts.onAssistantDone(parsed.responseId, finalText);
        break;
      }
      case 'response_done': {
        const leftover = (accumulatedTranscripts.get(parsed.responseId) || '').trim();
        if (leftover) {
          accumulatedTranscripts.delete(parsed.responseId);
          opts.onAssistantDone(parsed.responseId, leftover);
        }
        opts.onPhaseChange('waiting_speech');
        break;
      }
      case 'error': {
        const lower = parsed.message.toLowerCase();
        if (
          lower.includes('response_cancel_not_active') ||
          lower.includes('no active response') ||
          lower.includes('input_audio_transcription')
        ) {
          break;
        }
        opts.onError(parsed.message);
        break;
      }
      default:
        break;
    }
  };

  pc.onconnectionstatechange = () => {
    if (destroyed) return;
    if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
      cleanup();
      opts.onDisconnected?.();
    }
  };

  // Negotiate Offer SDP -> Answer SDP via stateless relay
  try {
    const offer = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 1200);
    const localSdp = pc.localDescription?.sdp || offer.sdp || '';

    const headers: Record<string, string> = {
      'Content-Type': 'application/sdp',
      'X-Realtime-Model': (opts.config.realtimeModel || DEFAULT_BAILIAN_REALTIME_MODEL).trim()
    };
    if (opts.config.workspaceId?.trim()) {
      headers['X-DashScope-Workspace-Id'] = opts.config.workspaceId.trim();
    }
    if (opts.config.apiKey.trim()) {
      headers['X-User-DashScope-Key'] = opts.config.apiKey.trim();
    } else if (opts.supabaseAccessToken) {
      headers.Authorization = `Bearer ${opts.supabaseAccessToken}`;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12_000);
    let res: Response;
    try {
      res = await fetch(proxyUrl, {
        method: 'POST',
        headers,
        body: localSdp,
        signal: controller.signal
      });
    } finally {
      window.clearTimeout(timer);
    }

    if (!res.ok) {
      let msg = `实时语音建连失败（HTTP ${res.status}）`;
      try {
        const j = (await res.json()) as { error?: string };
        if (j?.error) msg = j.error;
      } catch {
        // ignore
      }
      cleanup();
      opts.onError(msg);
      return null;
    }

    const answerSdp = await res.text();
    if (!answerSdp.includes('v=0')) {
      cleanup();
      opts.onError('实时语音节点返回了无效的 Answer SDP，请检查百炼服务与中转配置。');
      return null;
    }

    await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
  } catch (err) {
    cleanup();
    const isAbort = (err as Error)?.name === 'AbortError';
    opts.onError(
      isAbort
        ? '实时语音建连超时（>12s），请检查网络或中转服务状态。'
        : '无法连接实时语音中转服务，请检查网络或高级设置中的中转 URL。'
    );
    return null;
  }

  return {
    interrupt: () => {
      sendEvent({ type: 'response.cancel' });
      opts.onPhaseChange('waiting_speech');
    },
    commitTurn: () => {
      sendEvent({ type: 'input_audio_buffer.commit' });
      sendEvent({ type: 'response.create' });
      opts.onPhaseChange('ai_thinking');
    },
    sendUserText: (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      sendEvent({ type: 'response.cancel' });
      sendEvent({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [{ type: 'input_text', text: clean }]
        }
      });
      sendEvent({ type: 'response.create' });
      opts.onPhaseChange('ai_thinking');
    },
    updateInstructions: (instructions: string) => {
      sendEvent({
        type: 'session.update',
        session: { instructions }
      });
    },
    destroy: cleanup
  };
}
