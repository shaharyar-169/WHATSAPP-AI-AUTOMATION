const API_BASE = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    throw new Error(data.error || data.message || `Request failed (${response.status})`);
  }
  return data;
}

export const workspaceApi = {
  fetchWorkspaces: () => request('/api/tenants/workspaces'),
  testWorkspaceConnection: (businessId) =>
    request(`/api/tenants/workspaces/${encodeURIComponent(businessId)}/test`, {
      headers: {
        'X-Business-Id': businessId,
      },
    }),
  fetchWorkspaceSummary: (businessId) =>
    request(`/api/tenants/workspaces/${encodeURIComponent(businessId)}/summary`, {
      headers: {
        'X-Business-Id': businessId,
      },
    }),
};
