import type {
  CreateDelegationPayload,
  CreateLeavePayload,
  LeaveAuditLog,
  LeaveDelegation,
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

export interface PaginatedResult<T> {
  items: T[]
  totalCount: number
  page: number
  pageSize: number
  totalPages: number
}

async function requestWithResponse<T>(
  path: string,
  options: {
    method?: string
    token?: string | null
    body?: unknown
  } = {},
): Promise<{ data: T; response: Response }> {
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
      } else if (response.status === 429) {
        errorMessage = 'Çok fazla istek gönderildi. Lütfen biraz bekleyin.'
      }
    }
    throw new ApiError(errorMessage, response.status)
  }

  const data = (await response.json()) as T
  return { data, response }
}

async function request<T>(
  path: string,
  options: {
    method?: string
    token?: string | null
    body?: unknown
  } = {},
): Promise<T> {
  const { data } = await requestWithResponse<T>(path, options)
  return data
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

export async function getAuditLogs(
  token: string,
  page = 1,
  pageSize = 20,
): Promise<PaginatedResult<LeaveAuditLog>> {
  const { data, response } = await requestWithResponse<LeaveAuditLog[]>(
    `/api/leaves/audit-logs?page=${page}&pageSize=${pageSize}`,
    { token },
  )

  const totalCount = Number(response.headers.get('X-Total-Count')) || data.length
  const currentPage = Number(response.headers.get('X-Page')) || page
  const currentSize = Number(response.headers.get('X-Page-Size')) || pageSize
  const totalPages = Number(response.headers.get('X-Total-Pages')) || 1

  return {
    items: data,
    totalCount,
    page: currentPage,
    pageSize: currentSize,
    totalPages,
  }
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

export function getDelegations(token: string): Promise<LeaveDelegation[]> {
  return request<LeaveDelegation[]>('/api/delegations', { token })
}

export function getActiveIncomingDelegations(token: string): Promise<LeaveDelegation[]> {
  return request<LeaveDelegation[]>('/api/delegations/active-incoming', { token })
}

export function createDelegation(
  token: string,
  payload: CreateDelegationPayload,
): Promise<LeaveDelegation[]> {
  return request<LeaveDelegation[]>('/api/delegations', {
    method: 'POST',
    token,
    body: payload,
  })
}

export function revokeDelegation(token: string, id: number): Promise<LeaveDelegation> {
  return request<LeaveDelegation>(`/api/delegations/${id}`, {
    method: 'DELETE',
    token,
  })
}
