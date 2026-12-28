import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, EyeOff, ImagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { clearCustomWordImage, getWordMedia, upsertWordMedia } from '../db/database';
import { compressImageToDataUrl, fetchWordImageWithFallback } from '../lib/wordMedia';
import type { WordMediaRecord } from '../types/vocab';

interface EnglishWordMediaProps {
  wordId: string;
  wordText: string;
  revealed: boolean;
}

function isEditableElement(el: EventTarget | Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function EnglishWordMedia({ wordId, wordText, revealed }: EnglishWordMediaProps) {
  const [media, setMedia] = useState<WordMediaRecord | null>(null);
  const [loadedId, setLoadedId] = useState<string>('');
  const [expanded, setExpanded] = useState(false);
  const [fetchingWiki, setFetchingWiki] = useState(false);
  const [wikiEmpty, setWikiEmpty] = useState(false);
  const [imgLoadFailed, setImgLoadFailed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load persisted local media immediately on word change
  useEffect(() => {
    let cancelled = false;
    setExpanded(false);
    setFetchingWiki(false);
    setWikiEmpty(false);
    setImgLoadFailed(false);
    setRetryNonce(0);
    setStatusMsg(null);
    setMedia(null);
    setLoadedId('');

    void getWordMedia(wordId).then((rec) => {
      if (cancelled) return;
      setMedia(rec ?? null);
      setLoadedId(wordId);
      if (rec?.customImage) {
        setExpanded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [wordId]);

  const handleSaveBlob = useCallback(
    async (blob: Blob) => {
      try {
        const compressed = await compressImageToDataUrl(blob, 640, 0.75);
        const saved = await upsertWordMedia(wordId, { customImage: compressed });
        setMedia(saved);
        setExpanded(true);
        setWikiEmpty(false);
        setStatusMsg('已保存自定义助记图');
      } catch {
        setStatusMsg('图片处理失败，请更换图片再试');
      }
    },
    [wordId]
  );

  // Fetch Wikipedia thumbnail ONLY when expanded on demand and no custom/blocked state
  useEffect(() => {
    if (!revealed || !expanded || loadedId !== wordId) return;
    if (media?.customImage || media?.wikiBlocked || media?.wikiImageUrl) return;

    let cancelled = false;
    setFetchingWiki(true);
    setWikiEmpty(false);
    setImgLoadFailed(false);

    void fetchWordImageWithFallback(wordText, { timeoutMs: 4000 }).then(async (result) => {
      if (cancelled) return;
      setFetchingWiki(false);
      if (!result) {
        setWikiEmpty(true);
        return;
      }
      const saved = await upsertWordMedia(wordId, {
        wikiImageUrl: result.imageUrl,
        wikiExtract: result.extract
      });
      if (!cancelled) {
        setMedia(saved);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [expanded, loadedId, media?.customImage, media?.wikiBlocked, media?.wikiImageUrl, retryNonce, revealed, wordId, wordText]);

  // Keyboard shortcut `I` to toggle media section when card is revealed
  useEffect(() => {
    if (!revealed) return;
    function onKeyDown(e: KeyboardEvent) {
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setExpanded((v) => !v);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [revealed]);

  // Paste shortcut Cmd+V / Ctrl+V: active ONLY when revealed and focus not inside inputs
  useEffect(() => {
    if (!revealed) return;
    function onPaste(e: ClipboardEvent) {
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void handleSaveBlob(file);
          }
          return;
        }
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleSaveBlob, revealed]);

  if (!revealed) return null;

  const hasCustom = Boolean(media?.customImage);
  const isBlocked = Boolean(media?.wikiBlocked);
  const wikiUrl = !isBlocked ? media?.wikiImageUrl : undefined;

  async function handleBlockWiki() {
    const saved = await upsertWordMedia(wordId, {
      wikiBlocked: true,
      wikiImageUrl: undefined,
      wikiExtract: undefined
    });
    setMedia(saved);
    setWikiEmpty(false);
    setStatusMsg(null);
  }

  async function handleUnblockWiki() {
    const saved = await upsertWordMedia(wordId, { wikiBlocked: false });
    setMedia(saved);
    setWikiEmpty(false);
  }

  async function handleDeleteCustom() {
    const updated = await clearCustomWordImage(wordId);
    setMedia(updated ?? null);
    setStatusMsg(null);
    setExpanded(false);
  }

  return (
    <div className="space-y-2.5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleSaveBlob(file);
          e.target.value = '';
        }}
      />

      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 px-3.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>看图助记</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--muted)]">
            <kbd className="hidden rounded border border-[var(--line-strong)] bg-[var(--surface)] px-1 font-mono text-[10px] text-[var(--muted)] sm:inline-block">
              I
            </kbd>
            <ChevronDown className="h-4 w-4" />
          </span>
        </button>
      ) : (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
              <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
              {hasCustom ? '自定义助记图' : '词条看图助记'}
              {statusMsg && <span className="text-[var(--accent)]">· {statusMsg}</span>}
            </span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-expanded={true}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)]"
            >
              <span>收起</span>
              <kbd className="hidden rounded border border-[var(--line-strong)] bg-[var(--raised)] px-1 font-mono text-[10px] text-[var(--muted)] sm:inline-block">
                I
              </kbd>
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 1. Custom mnemonic image */}
          {hasCustom && media?.customImage && (
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-center overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2">
                <img
                  src={media.customImage}
                  alt={`${wordText} 自定义助记图`}
                  className="max-h-52 w-auto max-w-full rounded-lg object-contain"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--muted)]">
                  已缓存到本地，可直接按 Cmd+V 粘贴新图覆盖
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                  >
                    <ImagePlus className="h-3 w-3" />
                    替换
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCustom()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--warn)] hover:bg-[var(--raised)]"
                  >
                    <Trash2 className="h-3 w-3" />
                    删除
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. Loading Wikimedia summary */}
          {!hasCustom && fetchingWiki && (
            <div className="mt-3 flex h-28 items-center justify-center rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] text-xs text-[var(--muted)]">
              正在查找词条匹配配图…
            </div>
          )}

          {/* 3. External provider thumbnail (or clean SVG placeholder when image fails to load) */}
          {!hasCustom && !fetchingWiki && wikiUrl && (
            <div className="mt-3 space-y-2">
              {imgLoadFailed ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-4 py-5 text-center">
                  <svg
                    width="56"
                    height="56"
                    viewBox="0 0 56 56"
                    aria-hidden="true"
                    className="text-[var(--accent)]"
                  >
                    <rect
                      x="2"
                      y="2"
                      width="52"
                      height="52"
                      rx="14"
                      fill="var(--accent-soft)"
                      stroke="currentColor"
                      strokeOpacity="0.25"
                    />
                    <text
                      x="28"
                      y="35"
                      textAnchor="middle"
                      fill="currentColor"
                      fontSize="24"
                      fontWeight="600"
                      fontFamily="Georgia, serif"
                    >
                      {(wordText.trim()[0] || '?').toUpperCase()}
                    </text>
                  </svg>
                  <div className="text-xs font-medium text-[var(--ink)]">{wordText}</div>
                  <p className="max-w-xs text-[11px] leading-relaxed text-[var(--muted)]">
                    外部配图加载失败或当前网络不可达，可使用下方按钮粘贴或上传自定义助记图。
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-center overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2">
                  <img
                    src={wikiUrl}
                    alt={`${wordText} 词条配图`}
                    onError={() => setImgLoadFailed(true)}
                    className="max-h-52 w-auto max-w-full rounded-lg object-contain"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--muted)]">
                  {imgLoadFailed
                    ? '外部图源不可用 · 支持本地图替换'
                    : media?.wikiExtract
                      ? `词条图源 · ${media.wikiExtract}`
                      : '外部词条配图'}
                </span>
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  {imgLoadFailed ? (
                    <button
                      type="button"
                      onClick={() => {
                        setImgLoadFailed(false);
                        setRetryNonce((n) => n + 1);
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      重试获取配图
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleBlockWiki()}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                    >
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      图不对？隐藏
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                  >
                    <ImagePlus className="h-3 w-3" aria-hidden="true" />
                    替换/粘贴我的图
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. Empty or blocked fallback */}
          {!hasCustom && !fetchingWiki && !wikiUrl && (
            <div className="mt-3 flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] p-3.5 sm:flex-row sm:items-center">
              <div className="text-xs leading-relaxed text-[var(--ink-soft)]">
                {isBlocked
                  ? '已隐藏该词网络配图，可直接 Cmd+V 粘贴或上传自定义助记图'
                  : wikiEmpty
                    ? '暂无合适配图，可直接 Cmd+V 粘贴自定义图片'
                    : '可直接 Cmd+V 粘贴剪贴板图片或从本地上传'}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {isBlocked && (
                  <button
                    type="button"
                    onClick={() => void handleUnblockWiki()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    恢复网图
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line-strong)] bg-[var(--raised)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:opacity-90"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                  上传图片
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
