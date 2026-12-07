import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { API_BASE_URL, ApiError, checkHealth, login } from '../api'
import type { LoginResponse } from '../types'

interface LoginViewProps {
  onSuccess: (auth: LoginResponse) => void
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
    hint: 'Tüm talepleri görür ve onaylar',
  },
  {
    label: '1. Müdür',
    roleBadge: 'Manager',
    email: 'mudur1@sirket.com',
    hint: 'Personel 1–5 ekibini yönetir',
  },
  {
    label: '2. Müdür',
    roleBadge: 'Manager',
    email: 'mudur2@sirket.com',
    hint: 'Personel 6–10 ekibini yönetir',
  },
  {
    label: 'Personel 1',
    roleBadge: 'Employee',
    email: 'personel1@sirket.com',
    hint: 'Kendi izin taleplerini oluşturur',
  },
  {
    label: 'Personel 6',
    roleBadge: 'Employee',
    email: 'personel6@sirket.com',
    hint: '2. Müdür ekibinde personel',
  },
]

export function LoginView({ onSuccess }: LoginViewProps) {
  const [email, setEmail] = useState('patron@sirket.com')
  const [password, setPassword] = useState('Sifre123!')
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
    <div className="login-page">
      <div className="login-shell">
        <section className="login-card">
          <div className="login-brand">
            <div className="brand-mark" aria-hidden="true">
              İY
            </div>
            <div>
              <h1>İzin Yönetim Sistemi</h1>
              <p>Çalışan izin talepleri ve rol bazlı onay paneli</p>
            </div>
          </div>

          <div className="api-status-row">
            <span className={`status-dot status-dot--${apiState}`} />
            <span className="api-status-text">
              {apiState === 'checking' && `API bağlantısı kontrol ediliyor (${API_BASE_URL})`}
              {apiState === 'online' && `API bağlantısı aktif (${API_BASE_URL})`}
              {apiState === 'offline' && `API erişilemiyor (${API_BASE_URL})`}
            </span>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="form-field">
              <label htmlFor="login-email">Kurumsal E-posta</label>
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

            <div className="form-field">
              <label htmlFor="login-password">Şifre</label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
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
        </section>

        <aside className="demo-card" aria-label="Hızlı test hesapları">
          <div className="demo-card-header">
            <h2>Hızlı Test Hesapları</h2>
            <p>
              Tek tıkla bilgileri doldurup farklı rolleri test edebilirsiniz. Ortak şifre:{' '}
              <code>Sifre123!</code>
            </p>
          </div>

          <div className="demo-list">
            {DEMO_ACCOUNTS.map((account) => {
              const isSelected = email.trim().toLowerCase() === account.email
              return (
                <button
                  key={account.email}
                  type="button"
                  className={`demo-item ${isSelected ? 'demo-item--active' : ''}`}
                  onClick={() => handleSelectDemo(account)}
                >
                  <div className="demo-item-top">
                    <span className="demo-item-name">{account.label}</span>
                    <span className={`role-pill role-pill--${account.roleBadge.toLowerCase()}`}>
                      {account.roleBadge}
                    </span>
                  </div>
                  <span className="demo-item-email">{account.email}</span>
                  <span className="demo-item-hint">{account.hint}</span>
                </button>
              )
            })}
          </div>
        </aside>
      </div>
    </div>
  )
}
