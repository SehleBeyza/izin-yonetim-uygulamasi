import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, approveLeave, getAuditLogs, getLeaves, rejectLeave } from '../api'
import {
  calculateDays,
  formatAuditAction,
  formatDate,
  formatDateTime,
  formatRole,
  formatStatus,
  getInitials,
} from '../format'
import { createLeaveHubConnection } from '../realtime'
import type { RealtimeState } from '../realtime'
import type { LeaveAuditLog, LeaveRequest, LeaveStatus, User } from '../types'
import { LeaveModal } from './LeaveModal'
import { SidebarClock } from './SidebarClock'

interface DashboardProps {
  token: string
  user: User
  onLogout: () => void
}

type StatusFilter = 'All' | LeaveStatus
type ActiveView = StatusFilter | 'AuditLogs'

interface FeedbackBanner {
  type: 'success' | 'error'
  message: string
}

const VIEW_TITLES: Record<ActiveView, string> = {
  All: 'Tüm İzin Talepleri',
  Pending: 'Bekleyen Onaylar',
  Approved: 'Onaylanan Talepler',
  Rejected: 'Reddedilen Talepler',
  AuditLogs: 'İşlem ve Değişiklik Geçmişi',
}

const AUDIT_PAGE_SIZE = 20

export function Dashboard({ token, user, onLogout }: DashboardProps) {
  const [leaves, setLeaves] = useState<LeaveRequest[]>([])
  const [auditLogs, setAuditLogs] = useState<LeaveAuditLog[]>([])
  const [auditPage, setAuditPage] = useState(1)
  const [auditTotalPages, setAuditTotalPages] = useState(1)
  const [auditTotalCount, setAuditTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<ActiveView>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [actioningId, setActioningId] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null)
  const [realtimeState, setRealtimeState] = useState<RealtimeState>('connecting')
  const seenAuditIdsRef = useRef<Set<number>>(new Set())

  const canManageLeaves = user.role === 'Owner' || user.role === 'Manager'

  const refreshData = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const [leavesData, logsResult] = await Promise.all([
        getLeaves(token),
        getAuditLogs(token, auditPage, AUDIT_PAGE_SIZE),
      ])
      setLeaves(leavesData)
      setAuditLogs(logsResult.items)
      seenAuditIdsRef.current = new Set(logsResult.items.map((item) => item.id))
      setAuditTotalCount(logsResult.totalCount)
      setAuditTotalPages(logsResult.totalPages)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout()
        return
      }
      setLoadError(
        err instanceof ApiError ? err.message : 'Veriler yüklenirken hata oluştu.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [token, auditPage, onLogout])

  async function handleAuditPageChange(nextPage: number) {
    setIsLoading(true)
    setLoadError(null)
    try {
      const logsResult = await getAuditLogs(token, nextPage, AUDIT_PAGE_SIZE)
      setAuditLogs(logsResult.items)
      seenAuditIdsRef.current = new Set(logsResult.items.map((item) => item.id))
      setAuditPage(logsResult.page)
      setAuditTotalCount(logsResult.totalCount)
      setAuditTotalPages(logsResult.totalPages)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout()
        return
      }
      setLoadError(
        err instanceof ApiError ? err.message : 'İşlem geçmişi yüklenirken hata oluştu.',
      )
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([getLeaves(token), getAuditLogs(token, 1, AUDIT_PAGE_SIZE)])
      .then(([leavesData, logsResult]) => {
        if (!active) return
        setLeaves(leavesData)
        setAuditLogs(logsResult.items)
        setAuditPage(logsResult.page)
        setAuditTotalCount(logsResult.totalCount)
        setAuditTotalPages(logsResult.totalPages)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 401) {
          onLogout()
          return
        }
        setLoadError(
          err instanceof ApiError ? err.message : 'Veriler yüklenirken hata oluştu.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [token, onLogout])

  useEffect(() => {
    let active = true
    const connection = createLeaveHubConnection(token)

    connection.on<LeaveRequest>('LeaveCreated', (created) => {
      if (!active) return
      setLeaves((prev) => {
        if (prev.some((item) => item.id === created.id)) {
          return prev
        }
        return [created, ...prev]
      })
    })

    connection.on<LeaveRequest>('LeaveUpdated', (updated) => {
      if (!active) return
      setLeaves((prev) => {
        const exists = prev.some((item) => item.id === updated.id)
        if (!exists) {
          return [updated, ...prev]
        }
        return prev.map((item) => (item.id === updated.id ? updated : item))
      })
    })

    connection.on<LeaveAuditLog>('AuditLogCreated', (log) => {
      if (!active) return
      const isNew = !seenAuditIdsRef.current.has(log.id)
      if (isNew) {
        seenAuditIdsRef.current.add(log.id)
        setAuditLogs((prev) => [log, ...prev].slice(0, AUDIT_PAGE_SIZE))
        setAuditTotalCount((prev) => {
          const nextCount = prev + 1
          setAuditTotalPages(Math.max(Math.ceil(nextCount / AUDIT_PAGE_SIZE), 1))
          return nextCount
        })
      }

      if (log.actorId !== user.id) {
        const transition = log.oldStatus
          ? `${formatStatus(log.oldStatus)} → ${formatStatus(log.newStatus)}`
          : formatAuditAction(log.action)
        setFeedback({
          type: 'success',
          message: `Canlı bildirim: ${log.actorName} (${formatRole(log.actorRole)}) · #${log.leaveRequestId} (${transition})`,
        })
      }
    })

    connection.onStateChange((state) => {
      if (active) setRealtimeState(state)
    })

    void connection.start()

    return () => {
      active = false
      connection.stop()
    }
  }, [token, user.id])

  const stats = useMemo(() => {
    let pending = 0
    let approved = 0
    let rejected = 0
    for (const leave of leaves) {
      if (leave.status === 'Pending') pending += 1
      else if (leave.status === 'Approved') approved += 1
      else if (leave.status === 'Rejected') rejected += 1
    }
    return { total: leaves.length, pending, approved, rejected }
  }, [leaves])

  const filteredLeaves = useMemo(() => {
    if (activeView === 'AuditLogs') return []
    const query = searchQuery.trim().toLocaleLowerCase('tr-TR')
    return leaves.filter((leave) => {
      if (activeView !== 'All' && leave.status !== activeView) {
        return false
      }
      if (!query) {
        return true
      }
      return (
        leave.requesterName.toLocaleLowerCase('tr-TR').includes(query) ||
        leave.reason.toLocaleLowerCase('tr-TR').includes(query) ||
        formatRole(leave.requesterRole).toLocaleLowerCase('tr-TR').includes(query)
      )
    })
  }, [leaves, activeView, searchQuery])

  const filteredAuditLogs = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase('tr-TR')
    if (!query) return auditLogs
    return auditLogs.filter((log) => {
      return (
        log.actorName.toLocaleLowerCase('tr-TR').includes(query) ||
        log.requesterName.toLocaleLowerCase('tr-TR').includes(query) ||
        log.description.toLocaleLowerCase('tr-TR').includes(query) ||
        formatRole(log.actorRole).toLocaleLowerCase('tr-TR').includes(query) ||
        formatAuditAction(log.action).toLocaleLowerCase('tr-TR').includes(query) ||
        `#${log.leaveRequestId}`.includes(query)
      )
    })
  }, [auditLogs, searchQuery])

  async function handleStatusAction(id: number, action: 'approve' | 'reject') {
    setActioningId(id)
    setFeedback(null)
    try {
      const updated =
        action === 'approve'
          ? await approveLeave(token, id)
          : await rejectLeave(token, id)
      setLeaves((prev) => prev.map((item) => (item.id === id ? updated : item)))
      setFeedback({
        type: 'success',
        message:
          action === 'approve'
            ? `#${id} numaralı izin talebi onaylandı.`
            : `#${id} numaralı izin talebi reddedildi.`,
      })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout()
        return
      }
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Talep durumu güncellenirken hata oluştu.',
      })
    } finally {
      setActioningId(null)
    }
  }

  function handleCreated(created: LeaveRequest) {
    setIsModalOpen(false)
    if (user.role === 'Manager') {
      setFeedback({
        type: 'success',
        message: `İzin talebiniz (#${created.id}) oluşturuldu ve Patron onayına iletildi.`,
      })
    } else {
      setLeaves((prev) => {
        if (prev.some((item) => item.id === created.id)) return prev
        return [created, ...prev]
      })
      setFeedback({
        type: 'success',
        message: `İzin talebiniz (#${created.id}) başarıyla oluşturuldu.`,
      })
    }
  }

  const scopeDescription =
    activeView === 'AuditLogs'
      ? 'İzin taleplerinde kimin, ne zaman, hangi değişikliği yaptığının kalıcı kayıtları'
      : user.role === 'Owner'
        ? 'Tüm şirket çalışanları ve yöneticilerin izin kayıtları'
        : user.role === 'Manager'
          ? 'Bağlı ekibinizdeki personellerin izin kayıtları'
          : 'Kişisel izin talepleriniz ve onay durumları'

  const navItems: { key: StatusFilter; label: string; count: number; highlight?: boolean }[] = [
    { key: 'All', label: 'Tüm Talepler', count: stats.total },
    { key: 'Pending', label: 'Bekleyenler', count: stats.pending, highlight: true },
    { key: 'Approved', label: 'Onaylananlar', count: stats.approved },
    { key: 'Rejected', label: 'Reddedilenler', count: stats.rejected },
  ]

  return (
    <div className="workspace-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="brand-lockup">
            <span className="brand-square brand-square--sm" aria-hidden="true">
              İY
              <span className="brand-square-dot" />
            </span>
            <div>
              <span className="brand-name">İzin Yönetim</span>
              <span className="brand-tag">Kurumsal İK</span>
            </div>
          </div>

          <nav className="sidebar-nav" aria-label="İzin filtreleri">
            <span className="sidebar-section-label">Görünümler</span>
            {navItems.map((item) => {
              const isActive = activeView === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`nav-item ${isActive ? 'nav-item--active' : ''}`}
                  onClick={() => setActiveView(item.key)}
                >
                  <span className="nav-item-label">{item.label}</span>
                  <span
                    className={`nav-count ${
                      item.highlight && item.count > 0 ? 'nav-count--pending' : ''
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              )
            })}

            <span className="sidebar-section-label sidebar-section-label--spaced">
              Denetim
            </span>
            <button
              type="button"
              className={`nav-item ${activeView === 'AuditLogs' ? 'nav-item--active' : ''}`}
              onClick={() => setActiveView('AuditLogs')}
            >
              <span className="nav-item-label">İşlem Geçmişi</span>
              <span className="nav-count">{auditTotalCount}</span>
            </button>
          </nav>
        </div>

        <div className="sidebar-footer">
          <SidebarClock />

          <div className="realtime-pill">
            <span
              className={`status-dot status-dot--${
                realtimeState === 'connected'
                  ? 'online'
                  : realtimeState === 'disconnected'
                    ? 'offline'
                    : 'checking'
              }`}
              aria-hidden="true"
            />
            <span>
              {realtimeState === 'connected' && 'Canlı bildirim aktif'}
              {realtimeState === 'connecting' && 'Canlı bağlantı kuruluyor...'}
              {realtimeState === 'reconnecting' && 'Yeniden bağlanıyor...'}
              {realtimeState === 'disconnected' && 'Canlı bağlantı kapalı'}
            </span>
          </div>

          <div className="account-box">
            <div className="avatar-initials" aria-hidden="true">
              {getInitials(user.fullName)}
            </div>
            <div className="account-details">
              <span className="account-name">{user.fullName}</span>
              <span className="account-role">
                {formatRole(user.role)} · {user.email}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn--ghost btn--full btn--sm"
            onClick={onLogout}
          >
            Oturumu Kapat
          </button>
        </div>
      </aside>

      <div className="workspace-main">
        <header className="workspace-header">
          <div>
            <h1>{VIEW_TITLES[activeView]}</h1>
            <p className="workspace-subtitle">{scopeDescription}</p>
          </div>

          <div className="workspace-actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => void refreshData()}
              disabled={isLoading}
            >
              {isLoading ? 'Yenileniyor...' : 'Yenile'}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setIsModalOpen(true)}
            >
              <span className="btn-plus" aria-hidden="true">
                +
              </span>
              Yeni İzin Talebi
            </button>
          </div>
        </header>

        <section className="kpi-strip" aria-label="Özet istatistikler">
          <div className="kpi-cell">
            <span className="kpi-label">Toplam Kayıt</span>
            <strong className="kpi-value">{stats.total}</strong>
          </div>
          <div className="kpi-cell">
            <span className="kpi-label">
              <span className="dot dot--warning" aria-hidden="true" />
              Bekleyen
            </span>
            <strong className="kpi-value">{stats.pending}</strong>
          </div>
          <div className="kpi-cell">
            <span className="kpi-label">
              <span className="dot dot--success" aria-hidden="true" />
              Onaylanan
            </span>
            <strong className="kpi-value">{stats.approved}</strong>
          </div>
          <div className="kpi-cell">
            <span className="kpi-label">
              <span className="dot dot--danger" aria-hidden="true" />
              Reddedilen
            </span>
            <strong className="kpi-value">{stats.rejected}</strong>
          </div>
        </section>

        {feedback && (
          <div
            className={`alert alert--${feedback.type} alert--dismissible`}
            role="status"
            aria-live="polite"
          >
            <span>{feedback.message}</span>
            <button
              type="button"
              className="btn-icon btn-icon--sm"
              onClick={() => setFeedback(null)}
              aria-label="Bildirimi kapat"
            >
              ✕
            </button>
          </div>
        )}

        <section className="table-card">
          <div className="table-toolbar">
            <div className="search-input-wrap">
              <svg
                className="search-icon"
                viewBox="0 0 24 24"
                width="15"
                height="15"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <line x1="20" y1="20" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="search"
                aria-label="Ara"
                placeholder={
                  activeView === 'AuditLogs'
                    ? 'İşlemi yapan, çalışan, #ID veya açıklama ara...'
                    : 'Çalışan adı, rol veya izin sebebi ara...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <span className="table-meta-count">
              {activeView === 'AuditLogs'
                ? `Toplam ${auditTotalCount} kayıt · Sayfa ${auditPage} / ${auditTotalPages}`
                : `${filteredLeaves.length} kayıt gösteriliyor`}
            </span>
          </div>

          {loadError ? (
            <div className="empty-state">
              <p className="empty-title">Veriler yüklenemedi</p>
              <p className="empty-text">{loadError}</p>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => void refreshData()}
              >
                Tekrar Dene
              </button>
            </div>
          ) : isLoading ? (
            <div className="empty-state">
              <div className="spinner" aria-hidden="true" />
              <p className="empty-text">Kayıtlar yükleniyor...</p>
            </div>
          ) : activeView === 'AuditLogs' ? (
            filteredAuditLogs.length === 0 ? (
              <div className="empty-state">
                <p className="empty-title">İşlem kaydı bulunamadı</p>
                <p className="empty-text">
                  Arama kriterine uyan veya henüz kaydedilmiş bir değişiklik bulunmuyor.
                </p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>İşlemi Yapan</th>
                      <th>İzin Talebi</th>
                      <th>Değişiklik</th>
                      <th>Açıklama</th>
                      <th>Tarih & Saat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAuditLogs.map((log) => (
                      <tr key={log.id}>
                        <td>
                          <div className="person-cell">
                            <span
                              className="avatar-initials avatar-initials--sm"
                              aria-hidden="true"
                            >
                              {getInitials(log.actorName)}
                            </span>
                            <div className="person-meta">
                              <span className="person-name">{log.actorName}</span>
                              <span className="person-role">
                                {formatRole(log.actorRole)}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="nowrap">
                          <div className="person-meta">
                            <span className="person-name tabular">
                              #{log.leaveRequestId}
                            </span>
                            <span className="person-role">{log.requesterName}</span>
                          </div>
                        </td>
                        <td className="nowrap">
                          <div className="status-transition">
                            {log.oldStatus ? (
                              <>
                                <span
                                  className={`status-tag status-tag--${log.oldStatus.toLowerCase()}`}
                                >
                                  {formatStatus(log.oldStatus)}
                                </span>
                                <span className="transition-arrow" aria-hidden="true">
                                  →
                                </span>
                                <span
                                  className={`status-tag status-tag--${log.newStatus.toLowerCase()}`}
                                >
                                  {formatStatus(log.newStatus)}
                                </span>
                              </>
                            ) : (
                              <span className="status-tag status-tag--pending">
                                <span className="dot dot--warning" aria-hidden="true" />
                                {formatAuditAction(log.action)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="reason-col">{log.description}</td>
                        <td className="tabular nowrap muted-col">
                          {formatDateTime(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {auditTotalPages > 1 && (
                  <div className="pagination-bar">
                    <span className="pagination-info tabular">
                      Sayfa {auditPage} / {auditTotalPages} ({auditTotalCount} toplam kayıt)
                    </span>
                    <div className="pagination-actions">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={auditPage <= 1 || isLoading}
                        onClick={() => void handleAuditPageChange(auditPage - 1)}
                      >
                        ← Önceki
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={auditPage >= auditTotalPages || isLoading}
                        onClick={() => void handleAuditPageChange(auditPage + 1)}
                      >
                        Sonraki →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          ) : filteredLeaves.length === 0 ? (
            <div className="empty-state">
              <p className="empty-title">Kayıt bulunamadı</p>
              <p className="empty-text">
                {leaves.length === 0
                  ? 'Henüz oluşturulmuş bir izin talebi bulunmuyor.'
                  : 'Seçili görünüm veya arama kriterine uyan kayıt yok.'}
              </p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Çalışan</th>
                    <th>İzin Tarihleri</th>
                    <th>Süre</th>
                    <th>Sebep</th>
                    <th>Talep Tarihi</th>
                    <th>Durum</th>
                    {canManageLeaves && <th className="col-actions">İşlem</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredLeaves.map((leave) => {
                    const days = calculateDays(leave.startDate, leave.endDate)
                    const isSelf = leave.requesterId === user.id
                    const isBusy = actioningId === leave.id

                    return (
                      <tr key={leave.id}>
                        <td>
                          <div className="person-cell">
                            <span className="avatar-initials avatar-initials--sm" aria-hidden="true">
                              {getInitials(leave.requesterName)}
                            </span>
                            <div className="person-meta">
                              <span className="person-name">{leave.requesterName}</span>
                              <span className="person-role">{formatRole(leave.requesterRole)}</span>
                            </div>
                          </div>
                        </td>
                        <td className="tabular nowrap">
                          {formatDate(leave.startDate)} – {formatDate(leave.endDate)}
                        </td>
                        <td className="tabular nowrap">
                          <span className="duration-tag">{days} gün</span>
                        </td>
                        <td className="reason-col">{leave.reason}</td>
                        <td className="tabular nowrap muted-col">
                          {formatDateTime(leave.createdAt)}
                        </td>
                        <td className="nowrap">
                          <span className={`status-tag status-tag--${leave.status.toLowerCase()}`}>
                            <span
                              className={`dot dot--${
                                leave.status === 'Approved'
                                  ? 'success'
                                  : leave.status === 'Rejected'
                                    ? 'danger'
                                    : 'warning'
                              }`}
                              aria-hidden="true"
                            />
                            {formatStatus(leave.status)}
                          </span>
                        </td>
                        {canManageLeaves && (
                          <td className="col-actions">
                            {isSelf ? (
                              <span className="muted-col">Kendi talebiniz</span>
                            ) : (
                              <div className="action-group">
                                <button
                                  type="button"
                                  className="btn-inline btn-inline--approve"
                                  disabled={isBusy || leave.status === 'Approved'}
                                  onClick={() => void handleStatusAction(leave.id, 'approve')}
                                >
                                  {isBusy ? '...' : 'Onayla'}
                                </button>
                                <button
                                  type="button"
                                  className="btn-inline btn-inline--reject"
                                  disabled={isBusy || leave.status === 'Rejected'}
                                  onClick={() => void handleStatusAction(leave.id, 'reject')}
                                >
                                  {isBusy ? '...' : 'Reddet'}
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {isModalOpen && (
        <LeaveModal
          token={token}
          userRole={user.role}
          onClose={() => setIsModalOpen(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  )
}
