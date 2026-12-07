import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { API_BASE_URL, ApiError, checkHealth, login } from '../api'
import type { LoginResponse } from '../types'

interface LoginViewProps {
  onSuccess: (auth: LoginResponse) => void
}

interface DemoAccount {
  label: string
  roleLabel: string
  email: string
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { label: 'Patron', roleLabel: 'Owner', email: 'patron@sirket.com' },
  { label: '1. Müdür', roleLabel: 'Manager', email: 'mudur1@sirket.com' },
  { label: '2. Müdür', roleLabel: 'Manager', email: 'mudur2@sirket.com' },
  { label: 'Personel 1', roleLabel: 'Employee', email: 'personel1@sirket.com' },
  { label: 'Personel 6', roleLabel: 'Employee', email: 'personel6@sirket.com' },
]

export function LoginView({ onSuccess }: LoginViewProps) {
  const [email, setEmail] = useState('patron@sirket.com')
  const [password, setPassword] = useState('Sifre123!')
  const [showPassword, setShowPassword] = useState(false)
  const [showDemoList, setShowDemoList] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [apiState, setApiState] = useState<'checking' | 'online' | 'offline'>('checking')

  useEffect(() => {
    let active = true
    checkHealth()
      .then(() => {
        if (active) setApiState('online')
      })
      .catch(() => {
        if (active) setApiState('offline')
      })
    return () => {
      active = false
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!email.trim() || !password) {
      setError('E-posta ve şifre alanları zorunludur.')
      return
    }

    setIsSubmitting(true)
    try {
      const response = await login(email.trim(), password)
      onSuccess(response)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Giriş yapılırken beklenmeyen bir hata oluştu.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleSelectDemo(account: DemoAccount) {
    setEmail(account.email)
    setPassword('Sifre123!')
    setError(null)
  }

  return (
    <div className="auth-layout">
      <aside className="auth-brand-panel">
        <div className="auth-brand-top">
          <div className="brand-lockup">
            <span className="brand-square" aria-hidden="true">
              İY
              <span className="brand-square-dot" />
            </span>
            <div>
              <span className="brand-name">İzin Yönetim</span>
              <span className="brand-tag">Kurumsal İK Portalı</span>
            </div>
          </div>

          <div className="auth-editorial">
            <span className="editorial-kicker">İnsan Kaynakları</span>
            <h2>İzin süreçlerinizi tek merkezden, düzenli biçimde yönetin.</h2>
            <p>
              Çalışan izin talepleri, yönetici onay adımları ve ekip takibi tek bir
              kurumsal ekranda toplanır.
            </p>
          </div>

          <ul className="auth-feature-list">
            <li>
              <span className="feature-bullet" aria-hidden="true" />
              <div>
                <strong>Rol tabanlı yetki yapısı</strong>
                <span>Personel, Müdür ve Patron düzeyinde net erişim sınırları</span>
              </div>
            </li>
            <li>
              <span className="feature-bullet" aria-hidden="true" />
              <div>
                <strong>Hızlı onay ve e-posta bildirimi</strong>
                <span>Onaylanan veya reddedilen taleplerde otomatik bilgilendirme</span>
              </div>
            </li>
            <li>
              <span className="feature-bullet" aria-hidden="true" />
              <div>
                <strong>Şeffaf talep geçmişi</strong>
                <span>Tarih, süre ve durum bazında anlık filtreleme ve arama</span>
              </div>
            </li>
          </ul>
        </div>

        <div className="auth-brand-footer">
          <div className="api-status-inline" title={API_BASE_URL}>
            <span className={`status-dot status-dot--${apiState}`} />
            <span>
              {apiState === 'checking' && 'Sunucu kontrol ediliyor...'}
              {apiState === 'online' && 'Sistem çevrimiçi'}
              {apiState === 'offline' && 'API bağlantısı yok'}
            </span>
          </div>
          <span className="copyright-text">© 2026 İzin Yönetim</span>
        </div>
      </aside>

      <main className="auth-form-panel">
        <div className="auth-form-container">
          <div className="auth-form-header">
            <h1>Hesabınıza giriş yapın</h1>
            <p>Kurumsal e-posta adresiniz ve şifrenizle devam edin.</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="login-email">Kurumsal E-posta</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="ad.soyad@sirket.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="field">
              <div className="field-label-row">
                <label htmlFor="login-password">Şifre</label>
                <button
                  type="button"
                  className="field-link"
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? 'Gizle' : 'Göster'}
                </button>
              </div>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Şifrenizi girin"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            {error && (
              <div className="alert alert--error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn btn--primary btn--full"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
            </button>
          </form>

          <div className="demo-accordion">
            <button
              type="button"
              className="demo-accordion-trigger"
              aria-expanded={showDemoList}
              onClick={() => setShowDemoList((prev) => !prev)}
            >
              <span>Test ortamı kullanıcıları</span>
              <span className="demo-accordion-chevron">{showDemoList ? '−' : '+'}</span>
            </button>

            {showDemoList && (
              <div className="demo-accordion-body">
                <p className="demo-accordion-note">
                  Tek tıkla formu doldurabilirsiniz. Ortak şifre: <code>Sifre123!</code>
                </p>
                <div className="demo-table">
                  {DEMO_ACCOUNTS.map((account) => {
                    const isSelected = email.trim().toLowerCase() === account.email
                    return (
                      <button
                        key={account.email}
                        type="button"
                        className={`demo-row ${isSelected ? 'demo-row--active' : ''}`}
                        onClick={() => handleSelectDemo(account)}
                      >
                        <span className="demo-row-label">{account.label}</span>
                        <span className="demo-row-email">{account.email}</span>
                        <span className="demo-row-role">{account.roleLabel}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
