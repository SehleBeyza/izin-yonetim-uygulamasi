import type {
  CreateLeavePayload,
  LeaveAuditLog,
  LeaveRequest,
  LoginResponse,
  User,
} from './types'

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:5251'
export const API_BASE_URL = rawApiUrl.replace(/\/+$/, '')

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

interface ErrorBody {
  message?: string
  title?: string
}

async function request<T>(
  path: string,
  options: {
    method?: string
    token?: string | null
    body?: unknown
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(
      'Backend API sunucusuna ulaşılamadı. API servisinin çalıştığından emin olun.',
      0,
    )
  }

  if (!response.ok) {
    let errorMessage = `İstek başarısız oldu (HTTP ${response.status}).`
    try {
      const data = (await response.json()) as ErrorBody
      if (data.message) {
        errorMessage = data.message
      } else if (data.title) {
        errorMessage = data.title
      }
    } catch {
      if (response.status === 401) {
        errorMessage = 'Oturumunuz geçersiz veya süresi dolmuş. Lütfen tekrar giriş yapın.'
      } else if (response.status === 403) {
        errorMessage = 'Bu işlem için yetkiniz bulunmuyor.'
      }
    }
    throw new ApiError(errorMessage, response.status)
  }

  return (await response.json()) as T
}

export function checkHealth(): Promise<{ status: string }> {
  return request<{ status: string }>('/health')
}

export function login(email: string, password: string): Promise<LoginResponse> {
  return request<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  })
}

export function getMe(token: string): Promise<User> {
  return request<User>('/api/auth/me', { token })
}

export function getLeaves(token: string): Promise<LeaveRequest[]> {
  return request<LeaveRequest[]>('/api/leaves', { token })
}

export function getAuditLogs(token: string): Promise<LeaveAuditLog[]> {
  return request<LeaveAuditLog[]>('/api/leaves/audit-logs', { token })
}

export function createLeave(
  token: string,
  payload: CreateLeavePayload,
): Promise<LeaveRequest> {
  return request<LeaveRequest>('/api/leaves', {
    method: 'POST',
    token,
    body: payload,
  })
}

export function approveLeave(token: string, id: number): Promise<LeaveRequest> {
  return request<LeaveRequest>(`/api/leaves/${id}/approve`, {
    method: 'PUT',
    token,
  })
}

export function rejectLeave(token: string, id: number): Promise<LeaveRequest> {
  return request<LeaveRequest>(`/api/leaves/${id}/reject`, {
    method: 'PUT',
    token,
  })
}
