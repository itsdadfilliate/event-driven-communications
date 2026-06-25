import { useAuthStore } from '@/store/auth'

const BASE_URL = import.meta.env['VITE_API_URL'] ?? '/api/v1'

class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { params?: Record<string, string | number | boolean | undefined> } = {},
): Promise<T> {
  const token = useAuthStore.getState().token
  const { params, ...fetchOptions } = options

  let url = `${BASE_URL}${path}`
  if (params) {
    const searchParams = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) searchParams.set(k, String(v))
    }
    const qs = searchParams.toString()
    if (qs) url = `${url}?${qs}`
  }

  const res = await fetch(url, {
    ...fetchOptions,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...fetchOptions.headers,
    },
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: { code: 'UNKNOWN', message: res.statusText } }))
    throw new ApiError(
      err.error?.message ?? 'Request failed',
      res.status,
      err.error?.code ?? 'UNKNOWN',
    )
  }

  return res.json() as Promise<T>
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export const messagesApi = {
  list: (params?: Record<string, string | number | undefined>) =>
    request('/messages', { params }),
  getById: (id: string) => request(`/messages/${id}`),
  getStats: () => request('/messages/stats'),
  send: (body: unknown, idempotencyKey?: string) =>
    request('/messages', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
}

// ─── Voice ────────────────────────────────────────────────────────────────────

export const voiceApi = {
  list: (params?: Record<string, string | number | undefined>) =>
    request('/voice', { params }),
  getById: (id: string) => request(`/voice/${id}`),
  getStats: () => request('/voice/stats'),
  initiateCall: (body: unknown, idempotencyKey?: string) =>
    request('/voice/calls', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
}

// ─── AI Workflows ─────────────────────────────────────────────────────────────

export const aiApi = {
  listWorkflows: (params?: Record<string, string | number | undefined>) =>
    request('/ai/workflows', { params }),
  getWorkflow: (id: string) => request(`/ai/workflows/${id}`),
  createWorkflow: (body: unknown) =>
    request('/ai/workflows', { method: 'POST', body: JSON.stringify(body) }),
  activateWorkflow: (id: string) =>
    request(`/ai/workflows/${id}/activate`, { method: 'POST' }),
  getStats: () => request('/ai/workflows/stats'),
  listRuns: (workflowId: string, params?: Record<string, string | number | undefined>) =>
    request(`/ai/workflows/${workflowId}/runs`, { params }),
  triggerRun: (workflowId: string, input: unknown) =>
    request(`/ai/workflows/${workflowId}/runs`, {
      method: 'POST',
      body: JSON.stringify({ input }),
    }),
}

// ─── Audit ────────────────────────────────────────────────────────────────────

export const auditApi = {
  list: (params?: Record<string, string | number | undefined>) =>
    request('/audit', { params }),
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const authApi = {
  getToken: (apiKey: string) =>
    request<{ token: string }>('/auth/token', {
      method: 'POST',
      body: JSON.stringify({ apiKey }),
    }),
}
