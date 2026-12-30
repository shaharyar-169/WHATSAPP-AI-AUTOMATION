import { Router } from 'express';
import { GEMINI_MODEL, generateText, generateTextWithModel } from '../ai/geminiClient.js';

const router = Router();
const BENCHMARK_MODEL = 'gemini-3.5-flash-lite';
const ALLOWED_ASSISTANT_TYPES = new Set(['business', 'personal']);

router.post('/ai/chat', async (req, res) => {
  const requestStart = performance.now();
  const rawMessage = req.body?.message;
  const assistantType = req.body?.assistantType;

  if (typeof rawMessage !== 'string' || rawMessage.trim().length === 0) {
    return res.status(400).json({
      success: false,
      error: 'A non-empty "message" string is required.',
    });
  }

  if (typeof assistantType !== 'string' || !ALLOWED_ASSISTANT_TYPES.has(assistantType)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid "assistantType". Allowed values are "business" or "personal".',
    });
  }

  try {
    const geminiStart = performance.now();
    const response = await generateText(rawMessage.trim());
    const geminiDurationMs = Number((performance.now() - geminiStart).toFixed(2));
    const totalDurationMs = Number((performance.now() - requestStart).toFixed(2));
    const httpStatus = response?.sdkHttpResponse?.status ?? 200;
    const reply = response?.text ?? '';

    console.log('[AI Chat Timing]', {
      assistantType,
      model: GEMINI_MODEL,
      httpStatus,
      geminiDurationMs,
      totalDurationMs,
    });

    return res.json({
      success: true,
      reply,
      model: GEMINI_MODEL,
    });
  } catch (err) {
    const rawMsg = typeof err?.message === 'string' ? err.message : 'Gemini chat request failed.';
    const safeMsg = rawMsg.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]');
    const isConfigError = safeMsg.includes('GEMINI_API_KEY');
    const statusCode = isConfigError
      ? 500
      : typeof err?.status === 'number' && err.status >= 400 && err.status < 600
      ? err.status
      : 502;
    const totalDurationMs = Number((performance.now() - requestStart).toFixed(2));

    console.error('[AI Chat Error]', {
      assistantType,
      model: GEMINI_MODEL,
      statusCode,
      upstreamStatus: err?.status ?? null,
      totalDurationMs,
      message: safeMsg,
    });

    return res.status(statusCode).json({
      success: false,
      error: isConfigError
        ? 'Gemini API key is not configured properly on the server.'
        : 'Failed to generate AI chat response.',
    });
  }
});

router.post('/ai/test', async (req, res) => {
  const requestStart = performance.now();
  console.log(`[AI Timing] Incoming request received at ${new Date().toISOString()}`);

  const rawMessage = req.body?.message;

  if (typeof rawMessage !== 'string' || rawMessage.trim().length === 0) {
    return res.status(400).json({
      success: false,
      error: 'A non-empty "message" string is required.',
    });
  }

  try {
    const geminiStart = performance.now();
    console.log(
      `[AI Timing] Gemini API request started (model=${GEMINI_MODEL}, thinkingLevel=LOW, +${(
        geminiStart - requestStart
      ).toFixed(2)} ms)`
    );

    const response = await generateText(rawMessage.trim());

    const geminiEnd = performance.now();
    const geminiDuration = (geminiEnd - geminiStart).toFixed(2);
    const sdkHeaders = response?.sdkHttpResponse?.headers || {};
    const serverTiming =
      typeof sdkHeaders.get === 'function'
        ? sdkHeaders.get('server-timing')
        : sdkHeaders['server-timing'] || sdkHeaders['Server-Timing'] || null;

    console.log('[AI Diagnostics]', {
      httpStatus: response?.sdkHttpResponse?.status ?? 200,
      responseId: response?.responseId ?? null,
      usageMetadata: response?.usageMetadata ?? null,
      serverTiming,
      geminiDurationMs: Number(geminiDuration),
    });

    const text = response?.text ?? '';
    const totalDuration = (performance.now() - requestStart).toFixed(2);
    console.log(`[AI Timing] Total backend request duration: ${totalDuration} ms`);

    return res.json({
      success: true,
      model: GEMINI_MODEL,
      reply: text,
    });
  } catch (err) {
    const rawMsg = typeof err?.message === 'string' ? err.message : 'Gemini request failed.';
    // Strip any Google API key pattern before logging or returning
    const safeMsg = rawMsg.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]');
    const isConfigError = safeMsg.includes('GEMINI_API_KEY');
    const statusCode = isConfigError
      ? 500
      : typeof err?.status === 'number' && err.status >= 400 && err.status < 600
      ? err.status
      : 502;
    const totalDuration = (performance.now() - requestStart).toFixed(2);

    console.error('[AI Test Error]', {
      model: GEMINI_MODEL,
      statusCode,
      upstreamStatus: err?.status ?? null,
      durationMs: totalDuration,
      message: safeMsg,
    });

    return res.status(statusCode).json({
      success: false,
      error: isConfigError
        ? 'Gemini API key is not configured properly on the server.'
        : 'Failed to generate response from Gemini.',
      details: isConfigError ? undefined : safeMsg,
    });
  }
});

router.post('/ai/benchmark', async (req, res) => {
  const requestStart = performance.now();
  const rawMessage = req.body?.message;

  if (typeof rawMessage !== 'string' || rawMessage.trim().length === 0) {
    return res.status(400).json({
      success: false,
      error: 'A non-empty "message" string is required.',
    });
  }

  try {
    const geminiStart = performance.now();
    const response = await generateTextWithModel(BENCHMARK_MODEL, rawMessage.trim());
    const durationMs = Number((performance.now() - geminiStart).toFixed(2));
    const httpStatus = response?.sdkHttpResponse?.status ?? 200;
    const sdkHeaders = response?.sdkHttpResponse?.headers || {};
    const serverTiming =
      typeof sdkHeaders.get === 'function'
        ? sdkHeaders.get('server-timing')
        : sdkHeaders['server-timing'] || sdkHeaders['Server-Timing'] || null;
    const reply = response?.text ?? '';

    console.log('[AI Benchmark]', {
      model: BENCHMARK_MODEL,
      httpStatus,
      durationMs,
      serverTiming,
      responseId: response?.responseId ?? null,
      usageMetadata: response?.usageMetadata ?? null,
    });

    return res.json({
      success: true,
      model: BENCHMARK_MODEL,
      httpStatus,
      durationMs,
      serverTiming,
      reply,
    });
  } catch (err) {
    const rawMsg = typeof err?.message === 'string' ? err.message : 'Gemini benchmark failed.';
    const safeMsg = rawMsg.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]');
    const isConfigError = safeMsg.includes('GEMINI_API_KEY');
    const statusCode = isConfigError
      ? 500
      : typeof err?.status === 'number' && err.status >= 400 && err.status < 600
      ? err.status
      : 502;
    const durationMs = Number((performance.now() - requestStart).toFixed(2));

    console.error('[AI Benchmark Error]', {
      model: BENCHMARK_MODEL,
      statusCode,
      upstreamStatus: err?.status ?? null,
      durationMs,
      message: safeMsg,
    });

    return res.status(statusCode).json({
      success: false,
      model: BENCHMARK_MODEL,
      durationMs,
      error: isConfigError
        ? 'Gemini API key is not configured properly on the server.'
        : 'Failed to generate benchmark response from Gemini.',
      details: isConfigError ? undefined : safeMsg,
    });
  }
});

export default router;
