import { useCallback, useEffect, useState } from 'react'
import { ApiError, getMe } from './api'
import { Dashboard } from './components/Dashboard'
import { LoginView } from './components/LoginView'
import type { LoginResponse, User } from './types'
import './App.css'

const TOKEN_STORAGE_KEY = 'izin_yonetim_token'
const USER_STORAGE_KEY = 'izin_yonetim_user'

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY),
  )
  const [user, setUser] = useState<User | null>(() => readStoredUser())
  const [isVerifyingSession, setIsVerifyingSession] = useState<boolean>(() =>
    Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)),
  )

  const handleLogout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    localStorage.removeItem(USER_STORAGE_KEY)
    setToken(null)
    setUser(null)
    setIsVerifyingSession(false)
  }, [])

  const handleLoginSuccess = useCallback((auth: LoginResponse) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, auth.token)
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(auth.user))
    setToken(auth.token)
    setUser(auth.user)
    setIsVerifyingSession(false)
  }, [])

  useEffect(() => {
    if (!token) {
      return
    }

    let active = true
    getMe(token)
      .then((me) => {
        if (!active) return
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me))
        setUser(me)
        setIsVerifyingSession(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 401) {
          handleLogout()
          return
        }
        // API gecici olarak ulasilamiyorsa kayitli kullanici bilgisiyle paneli goster
        setIsVerifyingSession(false)
      })

    return () => {
      active = false
    }
  }, [token, handleLogout])

  if (isVerifyingSession) {
    return (
      <div className="session-loading">
        <div className="spinner" aria-hidden="true" />
        <p>Oturum doğrulanıyor...</p>
      </div>
    )
  }

  if (!token || !user) {
    return <LoginView onSuccess={handleLoginSuccess} />
  }

  return <Dashboard token={token} user={user} onLogout={handleLogout} />
}

export default App
