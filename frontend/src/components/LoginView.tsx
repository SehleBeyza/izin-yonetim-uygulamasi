import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { API_BASE_URL, ApiError, checkHealth, login } from '../api'
import type { ThemeId } from '../themes'
import type { LoginResponse } from '../types'
import { ThemeSwitcher } from './ThemeSwitcher'

interface LoginViewProps {
  theme: ThemeId
  onThemeChange: (theme: ThemeId) => void
  onSuccess: (auth: LoginResponse, rememberMe: boolean) => void
}

interface DemoAccount {
  label: string
  roleBadge: string
  email: string
  hint: string
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: 'Patron',
    roleBadge: 'Owner',
    email: 'patron@sirket.com',
    hint: 'Tüm talepler & onay',
  },
  {
    label: '1. Müdür',
    roleBadge: 'Manager',
    email: 'mudur1@sirket.com',
    hint: 'Personel 1–5 ekibi',
  },
  {
    label: '2. Müdür',
    roleBadge: 'Manager',
    email: 'mudur2@sirket.com',
    hint: 'Personel 6–10 ekibi',
  },
  {
    label: 'Personel 1',
    roleBadge: 'Employee',
    email: 'personel1@sirket.com',
    hint: 'Kendi talepleri',
  },
  {
    label: 'Personel 6',
    roleBadge: 'Employee',
    email: 'personel6@sirket.com',
    hint: '2. Müdür ekibi',
  },
]

export function LoginView({ theme, onThemeChange, onSuccess }: LoginViewProps) {
  const [email, setEmail] = useState('patron@sirket.com')
  const [password, setPassword] = useState('Sifre123!')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [showDemoAccounts, setShowDemoAccounts] = useState(true)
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
      onSuccess(response, rememberMe)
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
    <div className="login-page">
      <div className="ambient-layer" aria-hidden="true">
        <span className="ambient-orb ambient-orb--one" />
        <span className="ambient-orb ambient-orb--two" />
        <span className="ambient-orb ambient-orb--three" />
      </div>

      <div className="login-topbar">
        <div className="login-topbar-brand">
          <span className="brand-mark brand-mark--sm" aria-hidden="true">
            İY
          </span>
          <span className="login-topbar-name">İzin Yönetim</span>
        </div>

        <div className="login-topbar-right">
          <div className="api-pill" title={API_BASE_URL}>
            <span className={`status-dot status-dot--${apiState}`} />
            <span>
              {apiState === 'checking' && 'API kontrol ediliyor'}
              {apiState === 'online' && 'API aktif'}
              {apiState === 'offline' && 'API çevrimdışı'}
            </span>
          </div>
          <ThemeSwitcher theme={theme} onChange={onThemeChange} />
        </div>
      </div>

      <main className="login-center">
        <section className="glass-login-card">
          <div className="login-avatar" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </div>

          <div className="login-heading">
            <h1>Hoş Geldiniz</h1>
            <p>İzin yönetim paneline erişmek için bilgilerinizi girin</p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="glass-field">
              <label htmlFor="login-email">Kurumsal E-posta</label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <rect x="3" y="5" width="18" height="14" rx="2.5" />
                    <path d="m4 7 8 6 8-6" />
                  </svg>
                </span>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="ornek@sirket.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>
            </div>

            <div className="glass-field">
              <label htmlFor="login-password">Şifre</label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <rect x="4" y="11" width="16" height="10" rx="2.5" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                </span>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
                <button
                  type="button"
                  className="input-action-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-6.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div className="login-options">
              <label className="remember-check">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Oturumu açık tut</span>
              </label>

              <button
                type="button"
                className="text-link-btn"
                onClick={() => setShowDemoAccounts((prev) => !prev)}
              >
                {showDemoAccounts ? 'Test hesaplarını gizle' : 'Hızlı test hesapları'}
              </button>
            </div>

            {error && (
              <div className="alert alert--error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn btn--primary btn--pill btn--full"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
            </button>
          </form>

          {showDemoAccounts && (
            <div className="demo-dock">
              <div className="glass-divider">
                <span>veya hızlı test hesabı seç</span>
              </div>

              <div className="demo-grid">
                {DEMO_ACCOUNTS.map((account) => {
                  const isSelected = email.trim().toLowerCase() === account.email
                  return (
                    <button
                      key={account.email}
                      type="button"
                      className={`demo-chip ${isSelected ? 'demo-chip--active' : ''}`}
                      onClick={() => handleSelectDemo(account)}
                    >
                      <div className="demo-chip-top">
                        <span className="demo-chip-name">{account.label}</span>
                        <span className={`role-pill role-pill--sm role-pill--${account.roleBadge.toLowerCase()}`}>
                          {account.roleBadge}
                        </span>
                      </div>
                      <span className="demo-chip-hint">{account.hint}</span>
                    </button>
                  )
                })}
              </div>

              <p className="demo-password-note">
                Ortak test şifresi: <code>Sifre123!</code>
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
