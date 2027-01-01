const API_BASE = import.meta.env.VITE_API_URL || '';

/**
 * Fetch the dynamic welcome message for the selected business workspace.
 */
export async function fetchAIWelcome({ businessId }) {
  let response;

  try {
    response = await fetch(`${API_BASE}/api/ai/welcome`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Business-Id': businessId,
      },
    });
  } catch {
    throw new Error('Network error: Unable to reach the AI backend server.');
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.success) {
    throw new Error(data.error || data.message || `AI welcome failed (${response.status})`);
  }

  return data;
}

/**
 * Send a chat message to the backend Gemini AI endpoint for the active workspace.
 */
export async function sendAIChatMessage({
  message,
  assistantType,
  businessId,
  history = [],
  sessionId = 'default',
}) {
  let response;

  const headers = {
    'Content-Type': 'application/json',
    'X-Chat-Session-Id': sessionId,
  };
  if (businessId) {
    headers['X-Business-Id'] = businessId;
  }

  try {
    response = await fetch(`${API_BASE}/api/ai/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message, assistantType, history }),
    });
  } catch {
    throw new Error('Network error: Unable to reach the AI backend server.');
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.success) {
    throw new Error(data.error || data.message || `AI request failed (${response.status})`);
  }

  return data;
}
