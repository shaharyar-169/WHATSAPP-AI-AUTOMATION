import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '../../.env');

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

let cachedClient = null;

function ensureEnvLoaded() {
  if (process.env.GEMINI_API_KEY) return;
  if (typeof process.loadEnvFile === 'function' && fs.existsSync(ENV_PATH)) {
    try {
      process.loadEnvFile(ENV_PATH);
    } catch {
      // Ignore if environment is already configured externally
    }
  }
}

/**
 * Returns a reusable GoogleGenAI client initialized from GEMINI_API_KEY.
 */
export function getGeminiClient() {
  ensureEnvLoaded();

  const rawKey = process.env.GEMINI_API_KEY?.trim() || '';
  const apiKey = rawKey.replace(/^['"]|['"]$/g, '').trim();
  if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY_HERE') {
    throw new Error('GEMINI_API_KEY is missing or still set to the placeholder value in backend/.env.');
  }

  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        retryOptions: {
          attempts: 1,
        },
      },
    });
  }

  return cachedClient;
}

/**
 * Generates text using a specified Gemini model with LOW thinking level by default.
 */
export async function generateTextWithModel(model, contents, config = {}) {
  const ai = getGeminiClient();
  const mergedConfig = {
    ...config,
    thinkingConfig: {
      thinkingLevel: 'LOW',
      ...config?.thinkingConfig,
    },
  };

  return ai.models.generateContent({
    model,
    contents,
    config: mergedConfig,
  });
}

/**
 * Generates text using the configured Gemini Flash model with LOW thinking level by default.
 */
export async function generateText(contents, config = {}) {
  return generateTextWithModel(GEMINI_MODEL, contents, config);
}
