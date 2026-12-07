import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, createLeave } from '../api'
import { calculateDays, todayDateInputValue } from '../format'
import type { LeaveRequest } from '../types'

interface LeaveModalProps {
  token: string
  userRole: string
  onClose: () => void
  onCreated: (leave: LeaveRequest) => void
}

export function LeaveModal({ token, userRole, onClose, onCreated }: LeaveModalProps) {
  const today = todayDateInputValue()
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  const dayCount =
    startDate && endDate ? calculateDays(`${startDate}T00:00:00Z`, `${endDate}T00:00:00Z`) : 0

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!startDate || !endDate) {
      setError('Lütfen başlangıç ve bitiş tarihlerini seçin.')
      return
    }

    if (endDate < startDate) {
      setError('Bitiş tarihi başlangıç tarihinden önce olamaz.')
      return
    }

    const trimmedReason = reason.trim()
    if (!trimmedReason) {
      setError('Lütfen izin sebebinizi yazın.')
      return
    }

    if (trimmedReason.length > 500) {
      setError('İzin sebebi en fazla 500 karakter olabilir.')
      return
    }

    setIsSubmitting(true)
    try {
      const created = await createLeave(token, {
        startDate,
        endDate,
        reason: trimmedReason,
      })
      onCreated(created)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('İzin talebi oluşturulurken bir hata oluştu.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose()
        }
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="leave-modal-title">Yeni İzin Talebi</h2>
            <p className="modal-subtitle">
              {userRole === 'Manager'
                ? 'Talebiniz oluşturulduğunda Patron onayına düşecektir.'
                : 'Tarih aralığını ve izin sebebinizi belirtin.'}
            </p>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Kapat"
          >
            ✕
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="date-grid">
            <div className="field">
              <label htmlFor="leave-start-date">Başlangıç Tarihi</label>
              <input
                id="leave-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const nextStart = e.target.value
                  setStartDate(nextStart)
                  if (endDate && nextStart > endDate) {
                    setEndDate(nextStart)
                  }
                }}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="leave-end-date">Bitiş Tarihi</label>
              <input
                id="leave-end-date"
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
          </div>

          {dayCount > 0 && (
            <div className="duration-callout">
              <span>Toplam izin süresi</span>
              <strong className="tabular">{dayCount} gün</strong>
            </div>
          )}

          <div className="field">
            <div className="field-label-row">
              <label htmlFor="leave-reason">İzin Sebebi</label>
              <span className="char-count tabular">{reason.length} / 500</span>
            </div>
            <textarea
              id="leave-reason"
              rows={4}
              maxLength={500}
              placeholder="Örn: Yıllık izin, aile ziyareti, sağlık kontrolü..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          {error && (
            <div className="alert alert--error" role="alert">
              {error}
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Vazgeç
            </button>
            <button type="submit" className="btn btn--primary" disabled={isSubmitting}>
              {isSubmitting ? 'Kaydediliyor...' : 'Talebi Oluştur'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
