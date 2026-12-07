import { useCallback, useEffect, useMemo, useState } from 'react'
import { ApiError, approveLeave, getLeaves, rejectLeave } from '../api'
import {
  calculateDays,
  formatDate,
  formatDateTime,
  formatRole,
  formatStatus,
} from '../format'
import type { ThemeId } from '../themes'
import type { LeaveRequest, LeaveStatus, User } from '../types'
import { LeaveModal } from './LeaveModal'
import { ThemeSwitcher } from './ThemeSwitcher'

interface DashboardProps {
  token: string
  user: User
  theme: ThemeId
  onThemeChange: (theme: ThemeId) => void
  onLogout: () => void
}

type StatusFilter = 'All' | LeaveStatus

interface FeedbackBanner {
  type: 'success' | 'error'
  message: string
}

export function Dashboard({
  token,
  user,
  theme,
  onThemeChange,
  onLogout,
}: DashboardProps) {
  const [leaves, setLeaves] = useState<LeaveRequest[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [actioningId, setActioningId] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null)

  const canManageLeaves = user.role === 'Owner' || user.role === 'Manager'

  const refreshLeaves = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const data = await getLeaves(token)
      setLeaves(data)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout()
        return
      }
      setLoadError(
        err instanceof ApiError ? err.message : 'İzin talepleri yüklenirken hata oluştu.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [token, onLogout])

  useEffect(() => {
    let active = true
    getLeaves(token)
      .then((data) => {
        if (!active) return
        setLeaves(data)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 401) {
          onLogout()
          return
        }
        setLoadError(
          err instanceof ApiError ? err.message : 'İzin talepleri yüklenirken hata oluştu.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [token, onLogout])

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
    const query = searchQuery.trim().toLocaleLowerCase('tr-TR')
    return leaves.filter((leave) => {
      if (statusFilter !== 'All' && leave.status !== statusFilter) {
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
  }, [leaves, statusFilter, searchQuery])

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
      setLeaves((prev) => [created, ...prev])
      setFeedback({
        type: 'success',
        message: `İzin talebiniz (#${created.id}) başarıyla oluşturuldu.`,
      })
    }
  }

  const scopeDescription =
    user.role === 'Owner'
      ? 'Tüm şirket çalışanlarının ve müdürlerin izin taleplerini görüntülüyorsunuz.'
      : user.role === 'Manager'
        ? 'Size bağlı ekibinizdeki personellerin izin taleplerini görüntülüyorsunuz.'
        : 'Kendi oluşturduğunuz izin taleplerini görüntülüyorsunuz.'

  return (
    <div className="app-layout">
      <div className="ambient-layer ambient-layer--dashboard" aria-hidden="true">
        <span className="ambient-orb ambient-orb--one" />
        <span className="ambient-orb ambient-orb--two" />
      </div>

      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-brand">
            <div className="brand-mark brand-mark--sm" aria-hidden="true">
              İY
            </div>
            <div>
              <span className="topbar-title">İzin Yönetim Sistemi</span>
              <span className="topbar-subtitle">Kurumsal Talep ve Onay Paneli</span>
            </div>
          </div>

          <div className="topbar-user">
            <ThemeSwitcher theme={theme} onChange={onThemeChange} compact />

            <div className="user-meta">
              <div className="user-name-row">
                <span className="user-name">{user.fullName}</span>
                <span className={`role-pill role-pill--${user.role.toLowerCase()}`}>
                  {formatRole(user.role)}
                </span>
              </div>
              <span className="user-email">{user.email}</span>
            </div>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onLogout}
            >
              Çıkış Yap
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        <section className="page-header">
          <div>
            <h1>İzin Talepleri</h1>
            <p className="page-description">{scopeDescription}</p>
          </div>
          <div className="page-actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => void refreshLeaves()}
              disabled={isLoading}
            >
              {isLoading ? 'Yenileniyor...' : 'Yenile'}
            </button>
            <button
              type="button"
              className="btn btn--primary btn--pill"
              onClick={() => setIsModalOpen(true)}
            >
              + Yeni İzin Talebi
            </button>
          </div>
        </section>

        <section className="stats-grid" aria-label="Özet istatistikler">
          <div className="stat-card">
            <span className="stat-label">Toplam Talep</span>
            <strong className="stat-value">{stats.total}</strong>
          </div>
          <div className="stat-card stat-card--pending">
            <span className="stat-label">Bekleyen</span>
            <strong className="stat-value">{stats.pending}</strong>
          </div>
          <div className="stat-card stat-card--approved">
            <span className="stat-label">Onaylanan</span>
            <strong className="stat-value">{stats.approved}</strong>
          </div>
          <div className="stat-card stat-card--rejected">
            <span className="stat-label">Reddedilen</span>
            <strong className="stat-value">{stats.rejected}</strong>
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

        <section className="panel">
          <div className="toolbar">
            <div className="filter-group" role="tablist" aria-label="Durum filtresi">
              {(
                [
                  { key: 'All', label: `Tümü (${stats.total})` },
                  { key: 'Pending', label: `Bekleyen (${stats.pending})` },
                  { key: 'Approved', label: `Onaylanan (${stats.approved})` },
                  { key: 'Rejected', label: `Reddedilen (${stats.rejected})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === item.key}
                  className={`filter-pill ${statusFilter === item.key ? 'filter-pill--active' : ''}`}
                  onClick={() => setStatusFilter(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="search-box">
              <input
                type="search"
                aria-label="Talep ara"
                placeholder="Çalışan veya izin sebebi ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {loadError ? (
            <div className="empty-state">
              <p className="empty-title">Veriler yüklenemedi</p>
              <p className="empty-text">{loadError}</p>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => void refreshLeaves()}
              >
                Tekrar Dene
              </button>
            </div>
          ) : isLoading ? (
            <div className="empty-state">
              <div className="spinner" aria-hidden="true" />
              <p className="empty-text">İzin talepleri yükleniyor...</p>
            </div>
          ) : filteredLeaves.length === 0 ? (
            <div className="empty-state">
              <p className="empty-title">Gösterilecek izin talebi bulunamadı</p>
              <p className="empty-text">
                {leaves.length === 0
                  ? 'Henüz kayıtlı bir izin talebi yok. Yeni bir talep oluşturabilirsiniz.'
                  : 'Seçili filtre veya arama kriterine uyan kayıt bulunmuyor.'}
              </p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="leaves-table">
                <thead>
                  <tr>
                    <th>Talep Eden</th>
                    <th>Tarih Aralığı</th>
                    <th>Süre</th>
                    <th>İzin Sebebi</th>
                    <th>Oluşturulma</th>
                    <th>Durum</th>
                    {canManageLeaves && <th className="col-actions">İşlemler</th>}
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
                          <div className="requester-cell">
                            <span className="requester-name">{leave.requesterName}</span>
                            <span
                              className={`role-pill role-pill--sm role-pill--${leave.requesterRole.toLowerCase()}`}
                            >
                              {formatRole(leave.requesterRole)}
                            </span>
                          </div>
                        </td>
                        <td className="nowrap">
                          {formatDate(leave.startDate)} – {formatDate(leave.endDate)}
                        </td>
                        <td className="nowrap">
                          <span className="days-chip">{days} gün</span>
                        </td>
                        <td className="reason-cell">{leave.reason}</td>
                        <td className="nowrap muted-text">
                          {formatDateTime(leave.createdAt)}
                        </td>
                        <td className="nowrap">
                          <span className={`status-badge status-badge--${leave.status.toLowerCase()}`}>
                            {formatStatus(leave.status)}
                          </span>
                        </td>
                        {canManageLeaves && (
                          <td className="col-actions">
                            {isSelf ? (
                              <span className="muted-text">Kendi talebiniz</span>
                            ) : (
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn btn--approve btn--xs"
                                  disabled={isBusy || leave.status === 'Approved'}
                                  onClick={() => void handleStatusAction(leave.id, 'approve')}
                                >
                                  {isBusy ? '...' : 'Onayla'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--reject btn--xs"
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
      </main>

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
