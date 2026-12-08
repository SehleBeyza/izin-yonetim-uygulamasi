import type { AuditAction, LeaveStatus } from './types'

export function formatRole(role: string): string {
  switch (role) {
    case 'Owner':
      return 'Patron'
    case 'Manager':
      return 'Müdür'
    case 'Manager (Vekil)':
      return 'Müdür (Vekil)'
    case 'Owner (Vekil)':
      return 'Patron (Vekil)'
    case 'Employee':
      return 'Personel'
    default:
      return role
  }
}

export function formatStatus(status: LeaveStatus): string {
  switch (status) {
    case 'Pending':
      return 'Bekliyor'
    case 'Approved':
      return 'Onaylandı'
    case 'Rejected':
      return 'Reddedildi'
  }
}

export function formatAuditAction(action: AuditAction): string {
  switch (action) {
    case 'Created':
      return 'Talep Oluşturuldu'
    case 'Approved':
      return 'Onaylandı'
    case 'Rejected':
      return 'Reddedildi'
  }
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'İY'
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR')
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase('tr-TR')
}

export function formatDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) {
    return isoString
  }
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) {
    return isoString
  }
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function calculateDays(startIso: string, endIso: string): number {
  const start = new Date(startIso)
  const end = new Date(endIso)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 0
  }
  const startUtc = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
  const endUtc = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate())
  const diff = Math.round((endUtc - startUtc) / 86_400_000) + 1
  return diff > 0 ? diff : 0
}

export function todayDateInputValue(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
