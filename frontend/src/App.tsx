import { useCallback, useEffect, useState } from 'react'
import { ApiError, getMe } from './api'
import { Dashboard } from './components/Dashboard'
import { LoginView } from './components/LoginView'
import { getInitialTheme, THEME_STORAGE_KEY } from './themes'
import type { ThemeId } from './themes'
import type { LoginResponse, User } from './types'
import './App.css'

const TOKEN_STORAGE_KEY = 'izin_yonetim_token'
const USER_STORAGE_KEY = 'izin_yonetim_user'

function readStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY) ?? sessionStorage.getItem(TOKEN_STORAGE_KEY)
}

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY) ?? sessionStorage.getItem(USER_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

function App() {
  const [theme, setTheme] = useState<ThemeId>(() => getInitialTheme())
  const [token, setToken] = useState<string | null>(() => readStoredToken())
  const [user, setUser] = useState<User | null>(() => readStoredUser())
  const [isVerifyingSession, setIsVerifyingSession] = useState<boolean>(() =>
    Boolean(readStoredToken()),
  )

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

  const handleLogout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    localStorage.removeItem(USER_STORAGE_KEY)
    sessionStorage.removeItem(TOKEN_STORAGE_KEY)
    sessionStorage.removeItem(USER_STORAGE_KEY)
    setToken(null)
    setUser(null)
    setIsVerifyingSession(false)
  }, [])

  const handleLoginSuccess = useCallback((auth: LoginResponse, rememberMe: boolean) => {
    const targetStorage = rememberMe ? localStorage : sessionStorage
    const otherStorage = rememberMe ? sessionStorage : localStorage
    otherStorage.removeItem(TOKEN_STORAGE_KEY)
    otherStorage.removeItem(USER_STORAGE_KEY)
    targetStorage.setItem(TOKEN_STORAGE_KEY, auth.token)
    targetStorage.setItem(USER_STORAGE_KEY, JSON.stringify(auth.user))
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
        const targetStorage = localStorage.getItem(TOKEN_STORAGE_KEY)
          ? localStorage
          : sessionStorage
        targetStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me))
        setUser(me)
        setIsVerifyingSession(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 401) {
          handleLogout()
          return
        }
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
    return (
      <LoginView
        theme={theme}
        onThemeChange={setTheme}
        onSuccess={handleLoginSuccess}
      />
    )
  }

  return (
    <Dashboard
      token={token}
      user={user}
      theme={theme}
      onThemeChange={setTheme}
      onLogout={handleLogout}
    />
  )
}

export default App
