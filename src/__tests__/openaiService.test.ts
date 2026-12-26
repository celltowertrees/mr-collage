import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildStickerPrompt,
  clearSavedOpenAIKey,
  generateSticker,
  getSavedOpenAIKey,
  saveOpenAIKey,
} from '../services/openai';
import { IMAGE_MODEL, IMAGE_TIMEOUT_MS } from '../utils/openaiErrors';

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('OpenAI key storage helpers', () => {
  it('reads, saves, and clears the key under mr-collage-openai-key', () => {
    expect(getSavedOpenAIKey()).toBe('');
    saveOpenAIKey('sk-test-123');
    expect(localStorage.getItem('mr-collage-openai-key')).toBe('sk-test-123');
    expect(getSavedOpenAIKey()).toBe('sk-test-123');
    clearSavedOpenAIKey();
    expect(getSavedOpenAIKey()).toBe('');
  });
});

describe('buildStickerPrompt', () => {
  it('leads with the style preset when one is selected', () => {
    const prompt = buildStickerPrompt('a red balloon', 'Real Photograph');
    expect(prompt).toMatch(/^A real photograph of a red balloon\./);
    expect(prompt).toContain('transparent background');
  });

  it('leaves the prompt unstyled when no preset is selected', () => {
    const prompt = buildStickerPrompt('a red balloon', '');
    expect(prompt).toMatch(/^a red balloon\. Isolated subject/);
  });
});

describe('generateSticker', () => {
  it('posts to the generations endpoint and returns a PNG data URL', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: [{ b64_json: 'AAAA' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const url = await generateSticker({ prompt: 'a cat', style: '', apiKey: 'sk-test' });
    expect(url).toBe('data:image/png;base64,AAAA');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetchMock.mock.calls[0];
    expect(endpoint).toBe('https://api.openai.com/v1/images/generations');
    expect(JSON.parse(init?.body as string)).toMatchObject({
      model: IMAGE_MODEL,
      background: 'transparent',
      output_format: 'png',
    });
  });

  it('turns network failures into a descriptive connection error', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(
      generateSticker({ prompt: 'a cat', style: '', apiKey: 'sk-test' })
    ).rejects.toThrow(/Couldn't reach OpenAI/);
  });

  it('rethrows AbortError when cancelled by the caller', async () => {
    const controller = new AbortController();
    vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    const promise = generateSticker({
      prompt: 'a cat',
      style: '',
      apiKey: 'sk-test',
      signal: controller.signal,
    });
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('turns internal request timeouts into a descriptive timeout error', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    const promise = generateSticker({ prompt: 'a cat', style: '', apiKey: 'sk-test' });
    const expectation = expect(promise).rejects.toThrow(/No response from OpenAI after 180s/);
    await vi.advanceTimersByTimeAsync(IMAGE_TIMEOUT_MS + 100);
    await expectation;
  });
});
