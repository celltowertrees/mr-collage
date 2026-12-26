import { useEffect, useRef, useState } from 'react';
import type { GenerationData } from '../types';
import {
  STICKER_STYLES,
  clearSavedOpenAIKey,
  generateSticker,
  getSavedOpenAIKey,
  saveOpenAIKey,
} from '../services/openai';
import { decodeImage } from '../utils/stageCapture';

interface StickerGeneratorProps {
  onAddSticker: (src: string, name: string, width: number, height: number, generation: GenerationData) => void;
  onClose: () => void;
  // Set when regenerating an existing sticker: the dialog opens on the prompt
  // and style it was made from, and its result replaces that sticker.
  initial?: GenerationData;
}

export function StickerGenerator({ onAddSticker, onClose, initial }: StickerGeneratorProps) {
  const [prompt, setPrompt] = useState(initial?.prompt ?? '');
  // A style that's since been renamed or removed falls back to None rather
  // than leaving the select on a value it has no option for.
  const [style, setStyle] = useState(initial && initial.style in STICKER_STYLES ? initial.style : '');
  const title = initial ? 'Regenerate Sticker' : 'Generate Sticker';
  const [apiKey, setApiKey] = useState(() => getSavedOpenAIKey());
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  // The in-flight request, so Cancel (or closing the dialog) can abort it.
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const el = promptRef.current;
    if (!el) return;
    el.focus();
    // Caret at the end, so adding to a saved prompt is just typing.
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  // Abandon a request still running when the dialog goes away.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Tick a visible timer while waiting, so a slow generation reads as
  // "still working" rather than "frozen".
  useEffect(() => {
    if (!loading) return;
    const startedAt = Date.now();
    setElapsedSec(0);
    const id = setInterval(() => setElapsedSec(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [loading]);

  const cancel = () => {
    abortRef.current?.abort();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (loading) cancel();
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, loading]);

  const handleGenerate = async () => {
    if (loading) return;
    const key = apiKey.trim();
    const text = prompt.trim();
    if (!key) { setError('Enter your OpenAI API key.'); return; }
    if (!text) { setError('Enter a prompt.'); return; }

    saveOpenAIKey(key);
    setError(null);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const dataUrl = await generateSticker({
        prompt: text,
        style,
        apiKey: key,
        signal: controller.signal,
      });
      const img = await decodeImage(
        dataUrl,
        "OpenAI sent back image data, but it couldn't be decoded as a picture. Try generating again."
      );
      if (controller.signal.aborted) return;
      onAddSticker(dataUrl, text, img.naturalWidth, img.naturalHeight, { prompt: text, style });
      onClose();
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Sticker generation failed.');
      }
      setLoading(false);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleGenerate();
  };

  return (
    <div className="sticker-backdrop">
      <div className="sticker-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sticker-modal-header">
          <span className="sticker-modal-title">{title}</span>
          {!loading && (
            <button className="sticker-close-btn" onClick={onClose} title="Close (Esc)">✕</button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="sticker-form">
          <label className="sticker-label">
            <span>Prompt</span>
            <textarea
              ref={promptRef}
              className="sticker-prompt"
              placeholder="a fluffy orange cat wearing sunglasses"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              disabled={loading}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleGenerate();
              }}
            />
          </label>

          <label className="sticker-label">
            <span>Style</span>
            <select
              className="sticker-style-select"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              disabled={loading}
            >
              <option value="">None</option>
              {Object.keys(STICKER_STYLES).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>

          <details className="sticker-key-section">
            <summary className="sticker-key-summary">
              OpenAI API key {apiKey ? '(saved)' : '(required)'}
            </summary>
            <div className="sticker-key-row">
              <input
                type={showKey ? 'text' : 'password'}
                className="sticker-key-input"
                placeholder="sk-..."
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                disabled={loading}
                autoComplete="off"
              />
              <button
                type="button"
                className="sticker-key-toggle"
                onClick={() => setShowKey((v) => !v)}
                title={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? 'Hide' : 'Show'}
              </button>
              {apiKey && (
                <button
                  type="button"
                  className="sticker-key-toggle danger"
                  onClick={() => {
                    setApiKey('');
                    clearSavedOpenAIKey();
                  }}
                  title="Clear saved key"
                >
                  Clear
                </button>
              )}
            </div>
          </details>

          {error && <div className="sticker-error">{error}</div>}

          <div className="sticker-actions">
            {loading ? (
              <>
                <span className="sticker-hint sticker-progress">
                  Generating… {elapsedSec}s (usually 30–90s)
                </span>
                <button type="button" className="sticker-key-toggle" onClick={cancel}>
                  Cancel
                </button>
              </>
            ) : (
              <span className="sticker-hint">⌘↵ to generate</span>
            )}
            <button type="submit" className="sticker-generate-btn" disabled={loading}>
              {loading ? <span className="sticker-spinner" /> : initial ? '✦ Regenerate' : '✦ Generate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
