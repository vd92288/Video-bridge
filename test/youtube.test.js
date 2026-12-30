import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeYouTubeWithGemini, normalizeYouTubeUrl } from '../server.js';

const url = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
const shorts = 'https://www.youtube.com/shorts/jNQXAC9IVRw';
const key = 'test-key';
const response = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const overload = { error: { message: 'gemini-3.5-flash-lite is currently experiencing high demand.' } };

test('normalizes watch, shorts and short URLs to the same video input', () => {
  for (const input of [url, shorts, 'https://youtu.be/jNQXAC9IVRw?t=3']) assert.equal(normalizeYouTubeUrl(input), url);
});

test('reports the model actually requested and sends the video, not metadata', async () => {
  const result = await analyzeYouTubeWithGemini(shorts, 'Inspect the video', key, async (endpoint, options) => {
    assert.match(endpoint, /\/interactions$/);
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'gemini-3.5-flash-lite');
    assert.equal(body.store, false);
    assert.deepEqual(body.generation_config, {thinking_level:'minimal',max_output_tokens:2000});
    assert.deepEqual(body.input[0], { type: 'video', uri: url });
    return response(200, { output_text: 'Visible content at 00:03.' });
  });
  assert.equal(result.model, 'gemini-3.5-flash-lite');
  assert.equal(result.outputText, 'Visible content at 00:03.');
});

test('falls back once on provider overload and labels the fallback correctly', async () => {
  const attempts = [];
  const result = await analyzeYouTubeWithGemini(url, '', key, async (_, options) => {
    attempts.push(JSON.parse(options.body).model);
    return attempts.length === 1 ? response(400, overload) : response(200, { output_text: 'Visual observation.' });
  });
  assert.deepEqual(attempts, ['gemini-3.5-flash-lite', 'gemini-3.6-flash']);
  assert.equal(result.model, 'gemini-3.6-flash');
});

test('does not retry quota, permissions or invalid video input', async () => {
  for (const status of [429, 403, 400]) {
    let calls = 0;
    await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => {
      calls++;
      return response(status, { error: { message: 'Request rejected' } });
    }), /Request rejected/);
    assert.equal(calls, 1);
  }
});

test('reports both models unavailable without unbounded retries', async () => {
  let calls = 0;
  await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => {
    calls++;
    return response(503, overload);
  }), error => error.statusCode === 503);
  assert.equal(calls, 2);
});

test('rejects non-YouTube links before making a network request', async () => {
  await assert.rejects(analyzeYouTubeWithGemini('https://example.com/video', '', key, async () => {
    assert.fail('invalid URL must not reach Gemini');
  }), /not a supported YouTube URL/);
});

test('does not duplicate a request after an uncertain network failure', async () => {
  let calls = 0;
  await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => {
    calls++;
    throw new Error('network error');
  }), /network error/);
  assert.equal(calls, 1);
});


test('labels a provider timeout and never resubmits an uncertain request', async () => {
  let calls = 0;
  await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => {
    calls++;
    throw new DOMException('timed out','TimeoutError');
  }), error => error.statusCode === 504 && /gemini-3.5-flash-lite.*90 seconds/.test(error.message));
  assert.equal(calls,1);
});
