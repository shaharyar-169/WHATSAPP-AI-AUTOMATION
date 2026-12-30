const API_BASE = import.meta.env.VITE_API_URL || '';

/**
 * Send a chat message to the backend Gemini AI endpoint.
 */
export async function sendAIChatMessage({ message, assistantType }) {
  let response;

  try {
    response = await fetch(`${API_BASE}/api/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message, assistantType }),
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
