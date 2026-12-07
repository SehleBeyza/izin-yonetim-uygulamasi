export type UserRole = 'Owner' | 'Manager' | 'Employee'

export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected'

export type AuditAction = 'Created' | 'Approved' | 'Rejected'

export interface LeaveAuditLog {
  id: number
  leaveRequestId: number
  requesterId: string
  requesterName: string
  actorId: string
  actorName: string
  actorRole: UserRole | string
  action: AuditAction
  oldStatus: LeaveStatus | null
  newStatus: LeaveStatus
  description: string
  createdAt: string
}

export interface User {
  id: string
  fullName: string
  email: string
  role: UserRole | string
  managerId?: string | null
}

export interface LoginResponse {
  token: string
  user: User
}

export interface LeaveRequest {
  id: number
  requesterId: string
  requesterName: string
  requesterRole: UserRole | string
  startDate: string
  endDate: string
  reason: string
  status: LeaveStatus
  createdAt: string
}

export interface CreateLeavePayload {
  startDate: string
  endDate: string
  reason: string
}
