import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { api, ApiError } from '../lib/api'
import type { User } from '../lib/types'

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  adminLogin: (email: string, password: string) => Promise<User>
  register: (fullName: string, email: string, password: string) => Promise<User>
  demoLogin: () => Promise<User>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const me = await api.get<User>('/api/auth/me')
      setUser(me)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        // Keep the user signed out on any failure; pages will surface API problems.
      }
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const onUnauthorized = () => setUser(null)
    window.addEventListener('proofolio:unauthorized', onUnauthorized)
    return () => window.removeEventListener('proofolio:unauthorized', onUnauthorized)
  }, [refresh])

  const login = useCallback(async (email: string, password: string) => {
    const me = await api.post<User>('/api/auth/login', { email, password })
    setUser(me)
    return me
  }, [])

  const adminLogin = useCallback(async (email: string, password: string) => {
    const me = await api.post<User>('/api/admin/auth/login', { email, password })
    setUser(me)
    return me
  }, [])

  const register = useCallback(async (fullName: string, email: string, password: string) => {
    const me = await api.post<User>('/api/auth/register', { full_name: fullName, email, password })
    setUser(me)
    return me
  }, [])

  const demoLogin = useCallback(async () => {
    const me = await api.post<User>('/api/auth/demo-login')
    setUser(me)
    return me
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout')
    } finally {
      setUser(null)
    }
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, adminLogin, register, demoLogin, logout, refresh }),
    [user, loading, login, adminLogin, register, demoLogin, logout, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
