import { GEMINI_MODEL, generateText } from '../geminiClient.js';
import { buildBusinessSystemInstruction } from '../prompts/businessAssistantPrompt.js';
import {
  executeToolCall,
  getToolDeclarations,
  isInstallmentEnabledForBusiness,
} from '../tools/toolRegistry.js';
import {
  extractCustomersFromToolResult,
  saveToolCustomers,
} from '../../services/campaignService.js';
import { redactDbUri } from '../../services/tenantConnectionManager.js';

const MAX_TOOL_ITERATIONS = 5;

export function buildGeminiContents(message, history) {
  const turns = [];

  if (Array.isArray(history) && history.length > 0) {
    const sanitized = history
      .filter(
        (item) =>
          item &&
          !item.isWelcome &&
          (item.role === 'user' || item.role === 'assistant') &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0
      )
      .slice(-10);

    for (const item of sanitized) {
      const role = item.role === 'assistant' ? 'model' : 'user';
      if (turns.length === 0 && role === 'model') continue;
      turns.push({ role, parts: [{ text: item.text.trim() }] });
    }
  }

  turns.push({ role: 'user', parts: [{ text: message }] });
  return turns;
}

export async function runAIChat({
  message,
  assistantType,
  history = [],
  business = null,
  tenantPool = null,
  sessionId = 'default',
}) {
  const currentContents = buildGeminiContents(message, history);
  const supportsInstallments = isInstallmentEnabledForBusiness(business);
  const config = business
    ? {
        systemInstruction: buildBusinessSystemInstruction({ business, assistantType }),
        tools: [{ functionDeclarations: getToolDeclarations({ business }) }],
      }
    : {};

  let response = await generateText(currentContents, config);
  const toolsExecuted = [];
  let pendingAction = null;

  for (let step = 0; step < MAX_TOOL_ITERATIONS; step++) {
    const calls = response?.functionCalls;
    if (!calls || calls.length === 0 || !tenantPool) {
      break;
    }

    const modelContent = response?.candidates?.[0]?.content;
    if (modelContent) {
      currentContents.push(modelContent);
    }

    const functionResponseParts = [];
    for (const call of calls) {
      let toolResult;
      try {
        toolResult = await executeToolCall(call.name, call.args, {
          db: tenantPool,
          business,
          sessionId,
          supportsInstallments,
        });
        toolsExecuted.push(call.name);

        if (call.name === 'prepare_whatsapp_campaign' && toolResult?.actionPayload) {
          pendingAction = toolResult.actionPayload;
        } else {
          const extracted = extractCustomersFromToolResult(call.name, toolResult);
          if (extracted.length > 0) {
            saveToolCustomers(business.id, sessionId, extracted);
          }
        }
      } catch (toolErr) {
        toolResult = {
          success: false,
          error: redactDbUri(toolErr?.message || 'Tool execution failed.'),
        };
      }

      const sanitizedForGemini =
        call.name === 'prepare_whatsapp_campaign' && toolResult?.actionPayload
          ? { ...toolResult, actionPayload: undefined }
          : toolResult;

      functionResponseParts.push({
        functionResponse: {
          ...(call.id ? { id: call.id } : {}),
          name: call.name,
          response: { result: sanitizedForGemini },
        },
      });
    }

    currentContents.push({
      role: 'user',
      parts: functionResponseParts,
    });

    response = await generateText(currentContents, config);
  }

  return {
    reply: response?.text ?? '',
    model: GEMINI_MODEL,
    httpStatus: response?.sdkHttpResponse?.status ?? 200,
    toolsExecuted,
    action: pendingAction,
  };
}
